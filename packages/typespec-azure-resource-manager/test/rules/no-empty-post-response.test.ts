import { Tester } from "#test/tester.js";
import { getSourceLocation, type Entity } from "@typespec/compiler";
import {
  createLinterRuleTester,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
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

describe("custom ARM operations", () => {
  const provider = `
    @service @armProviderNamespace
    namespace Microsoft.Contoso;
  `;

  it("reports an empty 200 on a custom namespace POST", async () => {
    await tester
      .expect(
        `${provider}
        @post @route("/providers/Microsoft.Contoso/start")
        op /*invoke*/invoke(): { @statusCode statusCode: 200; } | ErrorResponse;
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("checks custom POSTs in child ARM namespaces", async () => {
    await tester
      .expect(
        `${provider}
        namespace Custom {
          @post @route("/providers/Microsoft.Contoso/start")
          op /*invoke*/invoke(): OkResponse | ErrorResponse;
        }
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("checks a custom interface POST without a resource association", async () => {
    await tester
      .expect(
        `${provider}
        interface CustomActions {
          @post @route("/providers/Microsoft.Contoso/start")
          /*invoke*/invoke(): OkResponse | ErrorResponse;
        }
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it.each([
    ["a payload", "{ @statusCode statusCode: 200; result: string; }"],
    ["a bodyless 204", "NoContentResponse"],
  ])("accepts custom POSTs with %s", async (_name, response) => {
    await tester
      .expect(
        `${provider}
        @post @route("/providers/Microsoft.Contoso/start")
        op invoke(): ${response} | ErrorResponse;
      `,
      )
      .toBeValid();
  });

  it("excludes a non-ARM service POST", async () => {
    await tester
      .expect(
        `
        @service namespace Contoso.DataPlane;
        @post @route("/start")
        op invoke(): OkResponse | ErrorResponse;
      `,
      )
      .toBeValid();
  });

  it("checks a concrete operation template alias once", async () => {
    await tester
      .expect(
        `${provider}
        @post @route("/providers/Microsoft.Contoso/start")
        op Start<Response>(): Response | ErrorResponse;
        op /*invoke*/invoke is Start<OkResponse>;
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("checks a concrete alias of a generic interface operation once", async () => {
    await tester
      .expect(
        `${provider}
        interface Actions<Response> {
          @post @route("/providers/Microsoft.Contoso/start")
          invoke(): Response | ErrorResponse;
        }
        alias ConcreteActions = Actions<OkResponse>;
        op /*invoke*/invoke is ConcreteActions.invoke;
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("checks an exposed operation inherited from a templated interface", async () => {
    await tester
      .expect(
        `${provider}
        interface Actions<Response> {
          @post @route("/providers/Microsoft.Contoso/start")
          /*invoke*/invoke(): Response | ErrorResponse;
        }
        interface CustomActions extends Actions<OkResponse> {}
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("checks an operation inherited into an ARM interface from another namespace", async () => {
    await tester
      .expect(
        `
        namespace Shared {
          interface Actions<Response> {
            @post @route("/providers/Microsoft.Contoso/start")
            /*invoke*/invoke(): Response | ErrorResponse;
          }
        }
        @service @armProviderNamespace
        namespace Microsoft.Contoso {
          interface CustomActions extends Shared.Actions<OkResponse> {}
        }
      `,
      )
      .toEmitDiagnostics(({ invoke }) => expected(invoke));
  });

  it("excludes an operation inherited into a non-ARM interface", async () => {
    await tester
      .expect(
        `
        @service @armProviderNamespace
        namespace Microsoft.Contoso {
          interface Actions<Response> {
            @post @route("/providers/Microsoft.Contoso/start")
            invoke(): Response | ErrorResponse;
          }
        }
        @service
        namespace Contoso.DataPlane {
          interface CustomActions extends Microsoft.Contoso.Actions<OkResponse> {}
        }
      `,
      )
      .toBeValid();
  });

  it("excludes a custom provider LRO with a bodyless 200", async () => {
    await tester
      .expect(
        `${provider}
        @armResourceOperations
        interface CustomActions {
          invoke is ArmProviderActionAsync<Response = OkResponse>;
        }
      `,
      )
      .toBeValid();
  });

  it("reports both operations sharing a bodyless response", async () => {
    await tester
      .expect(
        `${provider}
        model EmptyResponse { @statusCode statusCode: 200; }
        @post @route("/providers/Microsoft.Contoso/start")
        op /*start*/start(): EmptyResponse | ErrorResponse;
        @post @route("/providers/Microsoft.Contoso/stop")
        op /*stop*/stop(): EmptyResponse | ErrorResponse;
      `,
      )
      .toEmitDiagnostics(({ start, stop }) => [expected(start), expected(stop)]);
  });
});
