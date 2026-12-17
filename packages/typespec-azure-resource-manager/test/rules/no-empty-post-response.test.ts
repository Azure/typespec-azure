import { Tester } from "#test/tester.js";
import { getSourceLocation, type Entity } from "@typespec/compiler";
import {
  createLinterRuleTester,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";
import { noEmptyPostResponseRule } from "../../src/rules/no-empty-post-response.js";

const header = `
  @armProviderNamespace
  namespace Microsoft.Contoso;
  model Employee is ProxyResource<{}> {
    ...ResourceNameParameter<Employee>;
  }
`;

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    noEmptyPostResponseRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

function action(response: string, verb = "post") {
  return `${header}
    @armResourceOperations
    interface Employees {
      @${verb} @armResourceAction(Employee)
      /*hire*/hire(...ApiVersionParameter): ${response} | ErrorResponse;
    }
  `;
}

function expected(operation: Entity) {
  if (operation.entityKind !== "Type" || operation.kind !== "Operation") {
    throw new Error("Expected an operation diagnostic target.");
  }
  const location = getSourceLocation(operation);
  return {
    code: "@azure-tools/typespec-azure-resource-manager/no-empty-post-response",
    message: noEmptyPostResponseRule.messages.default,
    severity: "warning" as const,
    pos: location.pos,
    end: location.end,
  };
}

it.each([
  ["metadata-only response", "{ @statusCode _: 200; }"],
  ["headers are not a body", "{ @statusCode _: 200; @header etag: string; }"],
  [
    "one empty response variant",
    "{ @statusCode _: 200; result: string; } | { @statusCode _: 200; @header etag: string; }",
  ],
])("rejects a synchronous 200 %s", async (_name, response) => {
  await tester.expect(action(response)).toEmitDiagnostics(({ hire }) => expected(hire));
});

it.each([
  ["implicit model body", "{ @statusCode _: 200; result: boolean; }"],
  ["empty model payload", "{ @statusCode _: 200; @body result: {}; }"],
  ["no-content response", "{ @statusCode _: 204; }"],
])("accepts %s without duplicating other checks", async (_name, response) => {
  await tester.expect(action(response)).toBeValid();
});

it("accepts explicit scalar body without duplicating other checks", async () => {
  await tester.expect(action("{ @statusCode _: 200; @body result: string; }")).toBeValid();
});

it("accepts other success code without duplicating other checks", async () => {
  await tester.expect(action("{ @statusCode _: 201; result: string; }")).toBeValid();
});

it("does not apply the POST requirement to another verb", async () => {
  await tester.expect(action("{ @statusCode _: 200; }", "delete")).toBeValid();
});

it("checks the response customization of the synchronous ARM action template", async () => {
  await tester
    .expect(
      `${header}
        @armResourceOperations
        interface Employees {
          /*hire*/hire is ArmResourceActionSync<Employee, void, Response = { @statusCode _: 200; }>;
        }
      `,
    )
    .toEmitDiagnostics(({ hire }) => expected(hire));
});

it("accepts the documented 204 response customization", async () => {
  await tester
    .expect(
      `${header}
        @armResourceOperations
        interface Employees {
          hire is ArmResourceActionSync<Employee, void, Response = ArmNoContentResponse>;
        }
      `,
    )
    .toBeValid();
});

it("rejects the bodyless 200 response customization on a synchronous POST", async () => {
  await tester
    .expect(
      `${header}
        @armResourceOperations
        interface Employees {
          /*hire*/hire is ArmResourceActionSync<Employee, void, Response = OkResponse>;
        }
      `,
    )
    .toEmitDiagnostics(({ hire }) => expected(hire));
});

it("excludes the same bodyless 200 response customization on a long-running POST", async () => {
  await tester
    .expect(
      `${header}
        @armResourceOperations
        interface Employees {
          hire is ArmResourceActionAsync<Employee, void, Response = OkResponse>;
        }
      `,
    )
    .toBeValid();
});

it("rejects an explicit void body in the synchronous ARM action response", async () => {
  await tester
    .expect(
      `${header}
        @armResourceOperations
        interface Employees {
          /*hire*/hire is ArmResourceActionSync<Employee, void, Response = { @statusCode _: 200; @body result: void; }>;
        }
      `,
    )
    .toEmitDiagnostics(({ hire }) => expected(hire));
});

it("rejects a bodyless 200 response on a custom provider-level POST operation", async () => {
  await tester
    .expect(
      `${header}
        @route("/providers/Microsoft.Contoso/validate")
        @post
        op /*hire*/validate(...ApiVersionParameter): { @statusCode _: 200; } | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(({ hire }) => expected(hire));
});

it("does not report on non-ARM POST operations", async () => {
  await tester
    .expect(
      `
        namespace Contoso;
        @route("/validate")
        @post
        op validate(): { @statusCode _: 200; };
      `,
    )
    .toBeValid();
});

it("emits one warning for a concrete alias of a project-local POST template", async () => {
  await tester
    .expect(
      `${header}
        @route("/providers/Microsoft.Contoso/run")
        @post
        op RunAction<T>(...ApiVersionParameter): { @statusCode _: 200; } | ErrorResponse;

        op /*hire*/run is RunAction<string>;
      `,
    )
    .toEmitDiagnostics(({ hire }) => expected(hire));
});

it("preserves diagnostics on exposed POST operations inherited from a templated interface", async () => {
  await tester
    .expect(
      `${header}
        interface ProviderActions<T> {
          @post run(...ApiVersionParameter): { @statusCode _: 200; } | ErrorResponse;
        }

        @route("/providers/Microsoft.Contoso/run")
        interface Actions extends ProviderActions<string> {}
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-empty-post-response",
        message: noEmptyPostResponseRule.messages.default,
      },
    ]);
});
