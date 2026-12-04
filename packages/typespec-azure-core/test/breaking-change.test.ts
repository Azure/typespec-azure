import type {
  DecoratorContext,
  Interface,
  Model,
  ModelProperty,
  Namespace,
  Operation,
  Program,
} from "@typespec/compiler";
import { describe, expect, it } from "vitest";
import {
  $breakingChangeJustification,
  $lib,
  findSuppressions,
  getSuppressions,
} from "../src/index.js";
import { Tester } from "./test-host.js";

describe("suppression decorators", () => {
  it(
    "compiles approval decorators with only the Azure.Core library imported",
    { timeout: 30_000 },
    async () => {
      const { program } = await Tester.compile(`
      namespace Test;
      @breakingChangeJustification("Reviewed.", #{ kind: "OperationRemoved", since: "2025-01-01", path: "operations.read" })
      model Widget {}
    `);
      const widget = getModel(program, "Widget");
      expect(getSuppressions(program, widget)).toEqual([
        {
          kind: "OperationRemoved",
          reason: "Reviewed.",
          version: "2025-01-01",
          path: "operations.read",
        },
      ]);
    },
  );

  it("creates breaking-change diagnostics without the prototype library", async () => {
    const { program } = await Tester.compile(`
      namespace Test;
      model Widget {}
    `);
    const widget = getModel(program, "Widget");
    const diagnostic = $lib.createDiagnostic({
      code: "breaking-change",
      target: widget,
      format: { message: "Property 'legacy' was removed." },
    });
    expect(diagnostic).toMatchObject({
      code: "@azure-tools/typespec-azure-core/breaking-change",
      severity: "error",
      message: "Breaking change detected: Property 'legacy' was removed.",
    });
    expect(diagnostic.target).toBe(widget);
  });

  it("diagnoses invalid kinds passed through @breakingChangeJustification without storing approval metadata", async () => {
    const [{ program }, diagnostics] = await Tester.compileAndDiagnose(`
        namespace Test;
        @breakingChangeJustification("Reviewed.", #{ kind: "NotAKind" })
        model Widget {}
      `);
    const widget = getModel(program, "Widget");
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: "@azure-tools/typespec-azure-core/invalid-suppression-kind",
      severity: "warning",
      message:
        "Invalid 'kind' value 'NotAKind' in @breakingChangeJustification. Use a supported breaking change kind, such as 'ResponsePropertyRemoved'.",
    });
    expect(diagnostics[0].target).toBe(widget);
    expect(getSuppressions(program, widget)).toEqual([]);
  });

  it("stores approved breaking change suppressions", async () => {
    const { program } = await Tester.compile(`
      namespace Test;
      model Widget {}
    `);

    const widget = getModel(program, "Widget");

    $breakingChangeJustification(
      { program } as DecoratorContext,
      widget,
      "Reviewed and approved.",
      {
        kind: "RequestPropertyRemoved",
      },
    );

    expect(getSuppressions(program, widget)).toEqual([
      { kind: "RequestPropertyRemoved", reason: "Reviewed and approved." },
    ]);
  });

  it("appends multiple suppressions to the same type", async () => {
    const { program } = await Tester.compile(`
      namespace Test;
      model Widget {}
    `);

    const widget = getModel(program, "Widget");

    $breakingChangeJustification({ program } as DecoratorContext, widget, "First approval.");
    $breakingChangeJustification({ program } as DecoratorContext, widget, "Second approval.", {
      kind: "ResponsePropertyRemoved",
    });

    expect(getSuppressions(program, widget)).toEqual([
      { kind: undefined, reason: "First approval." },
      { kind: "ResponsePropertyRemoved", reason: "Second approval." },
    ]);
  });

  it("finds suppressions up the property hierarchy", async () => {
    const { program } = await Tester.compile(`
      namespace Test;
      model Widget {
        name: string;
      }
    `);

    const namespace = getNamespace(program);
    const widget = getModel(program, "Widget");
    const name = getProperty(widget, "name");

    $breakingChangeJustification(
      { program } as DecoratorContext,
      namespace,
      "Namespace-level approval.",
      { kind: "RequestPropertyRemoved" },
    );
    $breakingChangeJustification({ program } as DecoratorContext, widget, "Model-level approval.");
    $breakingChangeJustification(
      { program } as DecoratorContext,
      name,
      "Property-level approval.",
      {
        kind: "ResponsePropertyRemoved",
      },
    );

    expect(findSuppressions(program, name)).toEqual([
      {
        suppression: { kind: "ResponsePropertyRemoved", reason: "Property-level approval." },
        target: name,
      },
      {
        suppression: { kind: undefined, reason: "Model-level approval." },
        target: widget,
      },
      {
        suppression: { kind: "RequestPropertyRemoved", reason: "Namespace-level approval." },
        target: namespace,
      },
    ]);
  });

  it("finds suppressions through operation interface and namespace", async () => {
    const { program } = await Tester.compile(`
      namespace Test;

      interface Widgets {
        get(): string;
      }
    `);

    const namespace = getNamespace(program);
    const widgets = getInterface(namespace, "Widgets");
    const operation = getOperation(widgets, "get");

    $breakingChangeJustification(
      { program } as DecoratorContext,
      namespace,
      "Namespace-level approval.",
    );
    $breakingChangeJustification(
      { program } as DecoratorContext,
      widgets,
      "Interface-level approval.",
      {
        kind: "OperationRemoved",
      },
    );
    $breakingChangeJustification(
      { program } as DecoratorContext,
      operation,
      "Operation-level approval.",
      { kind: "OperationRouteChanged" },
    );

    expect(findSuppressions(program, operation)).toEqual([
      {
        suppression: { kind: "OperationRouteChanged", reason: "Operation-level approval." },
        target: operation,
      },
      {
        suppression: { kind: "OperationRemoved", reason: "Interface-level approval." },
        target: widgets,
      },
      {
        suppression: { kind: undefined, reason: "Namespace-level approval." },
        target: namespace,
      },
    ]);
  });

  it("reports a warning for an invalid suppression kind", async () => {
    const { program } = await Tester.compile(`
      namespace Test;
      model Widget {}
    `);

    const widget = getModel(program, "Widget");

    $breakingChangeJustification(
      { program } as DecoratorContext,
      widget,
      "Reviewed and approved.",
      {
        kind: "NotAKind",
      },
    );

    expect(getSuppressions(program, widget)).toEqual([]);
    expect(program.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "@azure-tools/typespec-azure-core/invalid-suppression-kind",
          severity: "warning",
          message:
            "Invalid 'kind' value 'NotAKind' in @breakingChangeJustification. Use a supported breaking change kind, such as 'ResponsePropertyRemoved'.",
        }),
      ]),
    );
  });

  it("finds suppressions through operation to namespace (no interface)", async () => {
    const { program } = await Tester.compile(`
      namespace Test {
        op standalone(): string;
      }
    `);

    const namespace = getNamespace(program);
    const operation = getOperation(namespace, "standalone");

    $breakingChangeJustification({ program } as DecoratorContext, namespace, "Namespace approval.");

    const suppressions = findSuppressions(program, operation);
    expect(suppressions).toEqual([
      {
        suppression: { kind: undefined, reason: "Namespace approval." },
        target: namespace,
      },
    ]);
  });
});

function getNamespace(program: Program): Namespace {
  const namespace = program.getGlobalNamespaceType().namespaces.get("Test");
  expect(namespace).toBeDefined();
  return namespace!;
}

function getModel(program: Program, modelName: string): Model {
  const model = getNamespace(program).models.get(modelName);
  expect(model).toBeDefined();
  return model!;
}

function getProperty(model: Model, propertyName: string): ModelProperty {
  const property = model.properties.get(propertyName);
  expect(property).toBeDefined();
  return property!;
}

function getInterface(namespace: Namespace, interfaceName: string): Interface {
  const iface = namespace.interfaces.get(interfaceName);
  expect(iface).toBeDefined();
  return iface!;
}

function getOperation(container: Interface | Namespace, operationName: string): Operation {
  const operation = container.operations.get(operationName);
  expect(operation).toBeDefined();
  return operation!;
}
