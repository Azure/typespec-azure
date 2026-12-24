import { Tester } from "#test/test-host.js";
import { navigateProgram, paramMessage, type Model } from "@typespec/compiler";
import { createLinterRuleTester } from "@typespec/compiler/testing";
import type { HttpService } from "@typespec/http";
import { describe, expect, it } from "vitest";
import { createHttpRule } from "../../src/rules/http-rule.js";

describe("createHttpRule", () => {
  it("dispatches httpService and deduplicated httpOperation hooks under the innermost service", async () => {
    const visitedServices: string[] = [];
    const visitedOperations: Array<{ op: string; service: string }> = [];

    const rule = createHttpRule({
      name: "test-http-hooks",
      severity: "warning",
      description: "Test HTTP hooks",
      messages: {
        default: paramMessage`${"op"} in ${"service"}`,
      },
      create(context) {
        return {
          httpService(service) {
            visitedServices.push(service.namespace.name);
          },
          httpOperation(httpOperation, service) {
            visitedOperations.push({
              op: httpOperation.operation.name,
              service: service.namespace.name,
            });
            context.reportDiagnostic({
              target: httpOperation.operation,
              format: { op: httpOperation.operation.name, service: service.namespace.name },
            });
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(runner, rule, "test-lib");
    await tester
      .expect(
        `
        @service namespace Outer {
          @get @route("/outer") op outerOp(): void;
          @service namespace Inner {
            @get @route("/inner") op innerOp(): void;
          }
        }
        namespace Outside {
          @get @route("/outside") op outsideOp(): void;
        }
      `,
      )
      .toEmitDiagnostics([
        { code: "test-lib/test-http-hooks", message: "outerOp in Outer" },
        { code: "test-lib/test-http-hooks", message: "innerOp in Inner" },
      ]);

    expect(visitedServices).toEqual(["Outer", "Inner"]);
    expect(visitedOperations).toEqual([
      { op: "outerOp", service: "Outer" },
      { op: "innerOp", service: "Inner" },
    ]);
  });

  it("composes root, standard semantic listeners, async exit, and rule options", async () => {
    const events: string[] = [];

    const rule = createHttpRule({
      name: "test-http-compose",
      severity: "warning",
      description: "Test composition",
      async: true,
      defaultOptions: { prefix: "checked" },
      messages: {
        default: paramMessage`${"summary"}`,
      },
      create(context) {
        let targetModel: Model | undefined;
        return {
          root() {
            events.push("root");
          },
          httpOperation(httpOperation) {
            events.push(`httpOperation:${httpOperation.operation.name}`);
          },
          model(model) {
            if (model.name === "Widget") {
              targetModel = model;
              events.push(`model:${model.name}`);
            }
          },
          async exit() {
            await Promise.resolve();
            events.push("exit");
            if (targetModel) {
              context.reportDiagnostic({
                target: targetModel,
                format: { summary: `${context.options.prefix}:${events.join(",")}` },
              });
            }
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(runner, rule, "test-lib");
    await tester
      .expect(
        `
        @service namespace Demo {
          model Widget { id: string; }
          @get @route("/widgets") op list(): Widget[];
        }
      `,
      )
      .toEmitDiagnostics({
        code: "test-lib/test-http-compose",
        message: "checked:root,httpOperation:list,model:Widget,exit",
      });
  });

  it("caches getAllHttpServices results per program across multiple HTTP rules", async () => {
    const firstSeen: HttpService[] = [];
    const secondSeen: HttpService[] = [];

    const firstRule = createHttpRule({
      name: "first-rule",
      severity: "warning",
      description: "First rule",
      messages: { default: "unused" },
      create() {
        return {
          httpService(service) {
            firstSeen.push(service);
          },
        };
      },
    });
    const secondRule = createHttpRule({
      name: "second-rule",
      severity: "warning",
      description: "Second rule",
      messages: { default: "unused" },
      create() {
        return {
          httpService(service) {
            secondSeen.push(service);
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const { program } = await runner.compile(`
      @service namespace Demo {
        @get @route("/widgets") op list(): void;
      }
    `);

    const dummyContext = { program, options: {}, reportDiagnostic() {} };
    navigateProgram(program, firstRule.create(dummyContext));
    navigateProgram(program, secondRule.create(dummyContext));

    expect(firstSeen).toHaveLength(1);
    expect(secondSeen).toHaveLength(1);
    expect(secondSeen[0]).toBe(firstSeen[0]);
  });
});
