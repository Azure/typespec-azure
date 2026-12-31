import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import {
  createLinterRuleTester,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { useStandardResponseCodesRule } from "../../src/rules/use-standard-response-codes.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.files({ "extra.tsp": "" }).import("./extra.tsp").createInstance();
  tester = createLinterRuleTester(
    runner,
    useStandardResponseCodesRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const header = `
  @service
  namespace Contoso.Example;
`;

const resource = `
  @service @armProviderNamespace
  namespace Microsoft.Example;
  model Properties { @visibility(Lifecycle.Read) provisioningState?: ResourceProvisioningState; }
  model Widget is TrackedResource<Properties> {
    ...ResourceNameParameter<Widget>;
  }
`;

function diagnostic(operationName: string, statusCode: number | string) {
  return {
    code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
    message: `Operation '${operationName}' defines disallowed response status '${statusCode}'. Use only 200, 201, 202, or 204 success responses.`,
  };
}

it.each([200, 201, 202, 204])("accepts allowed status %s", async (status) => {
  await tester
    .expect(`${header} @patch op read(): { @statusCode status: ${status}; };`)
    .toBeValid();
});

it.each([203, 206, 302, 400, 404, 500])("rejects disallowed status %s", async (status) => {
  await tester
    .expect(`${header} @patch op read(): { @statusCode status: ${status}; };`)
    .toEmitDiagnostics([diagnostic("read", status)]);
});

it("accepts a standard default error response", async () => {
  await tester.expect(`${header} @get op read(): string | CommonTypes.ErrorResponse;`).toBeValid();
});

it.each([
  [200, 299],
  [300, 399],
  [400, 499],
])("rejects status range %s-%s", async (start, end) => {
  await tester
    .expect(
      `${header}
      model Response {
        @statusCode @minValue(${start}) @maxValue(${end}) status: int32;
      }
      @patch op read(): Response;
    `,
    )
    .toEmitDiagnostics([diagnostic("read", `${start}-${end}`)]);
});

it("accepts a singleton allowed range", async () => {
  await tester
    .expect(
      `${header}
      model Response { @statusCode @minValue(200) @maxValue(200) status: int32; }
      @patch op read(): Response;
    `,
    )
    .toBeValid();
});

it("rejects a singleton disallowed range", async () => {
  await tester
    .expect(
      `${header}
      model Response { @statusCode @minValue(404) @maxValue(404) status: int32; }
      @patch op read(): Response;
    `,
    )
    .toEmitDiagnostics([diagnostic("read", 404)]);
});

it("reports each disallowed response code once across body variants", async () => {
  await tester
    .expect(
      `${header}
      model TextResponse { @statusCode status: 404; @body body: string; }
      model NumericResponse { @statusCode status: 404; @body body: int32; }
      @patch op read(): TextResponse | NumericResponse | { @statusCode status: 500; };
    `,
    )
    .toEmitDiagnostics([diagnostic("read", 404), diagnostic("read", 500)]);
});

it("reports concrete endpoints, not the shared template instance", async () => {
  await tester
    .expect(
      `${header}
      @patch op Template<T>(): { @statusCode status: 404; @body body: T; };
      @route("/one") op /*read*/read is Template<string>;
      @route("/two") op /*readAgain*/readAgain is Template<string>;
    `,
    )
    .toEmitDiagnostics(({ read, readAgain }) =>
      [read, readAgain].map((operation) => ({
        ...diagnostic(operation.name, 404),
        pos: getSourceLocation(operation).pos,
        end: getSourceLocation(operation).end,
      })),
    );
});

it("ignores operations outside a declared service", async () => {
  await tester
    .expect(
      `
        @service namespace Service {
          @get op read(): { @statusCode status: 404; };
        }
        namespace Outside {
          @get op readOutside(): { @statusCode status: 404; };
          @patch op update(): { @statusCode status: 500; };
        }
        op globalOp(): { @statusCode status: 404; };
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
        message:
          "GET operations must include a 200 response and may only use 202 as an additional success response code.",
      },
    ]);
});

it("checks global HTTP operations when no service is declared", async () => {
  await tester
    .expect(
      `
      @route("/read") @get op read(): { @statusCode _: 204; };
      @route("/update") @patch op update(): { @statusCode _: 500; };
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
        message:
          "GET operations must include a 200 response and may only use 202 as an additional success response code.",
      },
      diagnostic("update", 500),
    ]);
});

it("reports once for an operation in nested services", async () => {
  await tester
    .expect(
      `
      @service namespace Outer {
        @service namespace Inner {
          @get op read(): { @statusCode _: 204; };
        }
      }
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
        message:
          "GET operations must include a 200 response and may only use 202 as an additional success response code.",
      },
    ]);
});

it("rejects an explicit error response on a standard ARM action", async () => {
  await tester
    .expect(
      `${resource}
      @armResourceOperations interface Widgets {
        check is ArmResourceActionSync<Widget, void, ArmResponse<Widget>, Error = NotFoundResponse>;
      }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
      message:
        "Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.",
      target: "check",
    });
});

it("accepts a standard ARM action with the default error response", async () => {
  await tester
    .expect(
      `${resource}
      @armResourceOperations interface Widgets {
        check is ArmResourceActionSync<Widget, void, ArmResponse<Widget>>;
      }
    `,
    )
    .toBeValid();
});

it("rejects a redirect response on a standard ARM action", async () => {
  await tester
    .expect(
      `${resource}
      model RedirectResponse {
        @statusCode status: 302;
        @header("Location") location: string;
      }
      @armResourceOperations interface Widgets {
        redirect is ArmResourceActionSync<Widget, void, ArmResponse<Widget> | RedirectResponse>;
      }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
      message:
        "Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.",
      target: "redirect",
    });
});

it("rejects a status range on a standard ARM action", async () => {
  await tester
    .expect(
      `${resource}
      model RedirectRangeResponse {
        @statusCode @minValue(300) @maxValue(399) status: int32;
        @header("Location") location: string;
      }
      @armResourceOperations interface Widgets {
        redirect is ArmResourceActionSync<Widget, void, ArmResponse<Widget> | RedirectRangeResponse>;
      }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
      message:
        "Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.",
      target: "redirect",
    });
});

const examples = [
  `import "@typespec/http";
import "@azure-tools/typespec-azure-resource-manager";

using TypeSpec.Http;
using Azure.ResourceManager;

@service
@armProviderNamespace
namespace Microsoft.Contoso;

model WidgetProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ResourceProvisioningState;
}

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget, Error = NotFoundResponse>;
}
`,
  `import "@typespec/http";
import "@azure-tools/typespec-azure-resource-manager";

using TypeSpec.Http;
using Azure.ResourceManager;

@service
@armProviderNamespace
namespace Microsoft.Contoso;

model WidgetProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ResourceProvisioningState;
}

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget>;
}
`,
];

it("diagnoses the incorrect template fixture", async () => {
  await tester.expect({ "main.tsp": "", "extra.tsp": examples[0] }).toEmitDiagnostics([
    {
      code: "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes",
      message:
        "GET operations must include a 200 response and may only use 202 as an additional success response code.",
    },
  ]);
});

it("accepts the correct template fixture", async () => {
  await tester.expect({ "main.tsp": "", "extra.tsp": examples[1] }).toBeValid();
});

describe("ARM GET response codes", () => {
  const diagnosticCode = "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes";

  const resource = `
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
      useStandardResponseCodesRule,
      "@azure-tools/typespec-azure-resource-manager",
    );
  });

  it("warns when an ARM GET only returns an error response", async () => {
    await tester
      .expect(
        `${resource}
      @armResourceOperations
      interface Employees {
        @get
        @armResourceRead(Employee)
        get(...ResourceInstanceParameters<Employee>): ErrorResponse;
      }`,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "get" });
  });

  it("rejects an extra 201 response even when 200 is present", async () => {
    await tester
      .expect(
        `
      @service namespace Microsoft.Contoso;
      @get op read(): { @statusCode code: 200; } | { @statusCode code: 201; };
    `,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "read" });
  });

  it("warns for a GET in a nested ARM namespace", async () => {
    await tester
      .expect(
        `${resource}
      namespace Nested {
        @armResourceOperations
        interface Employees {
          @get
          @armResourceRead(Employee)
          get(...ResourceInstanceParameters<Employee>): ErrorResponse;
        }
      }`,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "get" });
  });

  it("rejects a resource read customized to return only 204", async () => {
    await tester
      .expect(
        `${resource}
      model NoContent {
        @statusCode statusCode: 204;
      }
      @armResourceOperations
      interface Employees {
        get is ArmResourceRead<Employee, Response = NoContent>;
      }`,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "get" });
  });

  it("checks a GET in an ARM service without a provider decorator", async () => {
    await tester
      .expect(
        `
      @service
      namespace Microsoft.Contoso;

      @get
      op get(): { @statusCode statusCode: 204 };
      `,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "get" });
  });

  it("ignores global SDK customization operations outside the service", async () => {
    await tester
      .expect(
        `
      @armProviderNamespace
      namespace Microsoft.Contoso {
        model Employee is ProxyResource<{}> {
          ...ResourceNameParameter<Employee>;
        }
        @armResourceOperations
        interface Employees {
          get is ArmResourceRead<Employee>;
        }
      }
      op sdkCustomization(): { @statusCode statusCode: 204 };
      `,
      )
      .toBeValid();
  });

  it("reports one GET diagnostic for missing 200 and multiple disallowed codes", async () => {
    await tester
      .expect(
        `
      @service namespace Microsoft.Contoso;
      @get op read(): { @statusCode code: 201; }
        | { @statusCode code: 404; } | { @statusCode code: 500; };
    `,
      )
      .toEmitDiagnostics({
        code: diagnosticCode,
        message:
          "GET operations must include a 200 response and may only use 202 as an additional success response code.",
        target: "read",
      });
  });

  it("checks the combined GET and non-GET policies without duplicate diagnostics", async () => {
    await tester
      .expect(
        `
      @service namespace Microsoft.Contoso;
      @get op read(): { @statusCode code: 200; } | { @statusCode code: 204; }
        | { @statusCode code: 404; };
      @post op create(): { @statusCode code: 201; } | { @statusCode code: 404; };
    `,
      )
      .toEmitDiagnostics([
        {
          code: diagnosticCode,
          message:
            "GET operations must include a 200 response and may only use 202 as an additional success response code.",
          target: "read",
        },
        {
          code: diagnosticCode,
          message:
            "Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.",
          target: "create",
        },
      ]);
  });

  it("allows 202 without requiring a Location header when 200 exists", async () => {
    await tester
      .expect(
        `
      @service namespace Microsoft.Contoso;
      @get op read(): { @statusCode code: 200; } | { @statusCode code: 202; };
    `,
      )
      .toBeValid();
  });

  it("rejects a GET with only 202 and default responses", async () => {
    await tester
      .expect(
        `
      @service namespace Microsoft.Contoso;
      @get op read(): { @statusCode code: 202; } | ErrorResponse;
    `,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "read" });
  });

  it("does not count a default response as the required 200", async () => {
    await tester
      .expect(
        `
        @service namespace Microsoft.Contoso;
        @get op read(): ErrorResponse;
      `,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "read" });
  });

  it.each(["@statusCode @minValue(200) @maxValue(200) code: int32;", "@statusCode code: 200;"])(
    "accepts equivalent literal and singleton 200 responses: %s",
    async (status) => {
      await tester
        .expect(
          `
      @service namespace Microsoft.Contoso;
      model Result { ${status} @body body: string; }
      @get op read(): Result;
    `,
        )
        .toBeValid();
    },
  );

  it("rejects a non-singleton range containing 200", async () => {
    await tester
      .expect(
        `
        @service namespace Microsoft.Contoso;
        model Additional {
          @statusCode @minValue(200) @maxValue(202) code: int32;
        }
        @get op read(): { @statusCode code: 200; @body body: string; } | Additional;
      `,
      )
      .toEmitDiagnostics({ code: diagnosticCode, target: "read" });
  });
});

describe("ARM PATCH response codes", () => {
  const code = "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes";
  const syncMessage =
    "Synchronous PATCH operations must use 200 and no other numeric response codes.";
  const lroMessage =
    "Long-running PATCH operations must use 200 and 202 and no other numeric response codes.";
  const bodyMessage = "The 202 response of a long-running PATCH operation must not have a body.";

  function patchFixture(operations: string, declarations = ""): string {
    return `
      @armProviderNamespace
      namespace Microsoft.Contoso;
      model Ok { @statusCode code: 200; @body value: string; }
      model Status {
        @Azure.Core.lroStatus status: "Succeeded" | "Failed" | "Canceled" | "Running";
      }
      model Started {
        @statusCode code: 200;
        @Azure.Core.pollingLocation @header("Operation-Location")
        location: ResourceLocation<Status>;
        @body value: string;
      }
      model AcceptedLro {
        @statusCode code: 202;
        @Azure.Core.pollingLocation @header("Operation-Location")
        location: ResourceLocation<Status>;
      }
      model Accepted { @statusCode code: 202; @header location?: string; }
      ${declarations}
      ${operations}
    `;
  }

  function patch(name: string, returnType: string): string {
    return `@route("/${name}") @patch op ${name}(): ${returnType};`;
  }

  it("reports an empty response set", async () => {
    await tester
      .expect(patchFixture(patch("empty", "Empty"), "union Empty {}"))
      .toEmitDiagnostics({ code, message: "PATCH operations must have at least one response." });
  });

  it("checks only the numeric response sets for sync and LRO PATCH", async () => {
    await tester
      .expect(
        patchFixture(
          [
            patch("syncWithDefault", "Ok | ErrorResponse"),
            patch("syncWithoutDefault", "Ok"),
            patch("lroWithDefault", "Started | Accepted | ErrorResponse"),
            patch("lroWithoutDefault", "Started | Accepted"),
          ].join("\n"),
        ),
      )
      .toBeValid();
  });

  it("rejects missing and extra numeric codes for sync and LRO PATCH", async () => {
    await tester
      .expect(
        patchFixture(
          [
            patch("syncMissing200", "ErrorResponse"),
            patch("syncExtra", "Ok | ArmNoContentResponse | ErrorResponse"),
            patch("syncUnexpected202", "Ok | Accepted | ErrorResponse"),
            patch("lroMissing202", "Started | ErrorResponse"),
            patch("lroMissing200", "AcceptedLro | ErrorResponse"),
            patch("lroExtra", "Started | Accepted | ArmNoContentResponse | ErrorResponse"),
          ].join("\n"),
        ),
      )
      .toEmitDiagnostics([
        { code, message: syncMessage },
        { code, message: syncMessage },
        { code, message: syncMessage },
        { code, message: lroMessage },
        { code, message: lroMessage },
        { code, message: lroMessage },
      ]);
  });

  it("reports invalid response codes and a body on any 202 variant", async () => {
    await tester
      .expect(
        patchFixture(
          patch(
            "bodyVariants",
            "Started | Accepted | AcceptedWithBodyRange | Both | ArmNoContentResponse | ErrorResponse",
          ),
          `model AcceptedWithBodyRange {
             @statusCode @minValue(202) @maxValue(202) code: int32;
             @body value: string;
           }
           model Both {
        @statusCode code: 200 | 202;
        @Azure.Core.pollingLocation @header("Operation-Location")
        location: ResourceLocation<Status>;
        @body value: string;
      }`,
        ),
      )
      .toEmitDiagnostics([
        { code, message: lroMessage },
        { code, message: bodyMessage },
      ]);
  });

  it("limits PATCH checks to ARM providers and retains the general allowlist elsewhere", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace namespace Microsoft.Contoso {
          namespace Nested {
            @route("/nested") @patch op nested(): { @statusCode code: 204; };
          }
        }
        @service namespace Contoso {
          @route("/allowed") @patch op allowed(): { @statusCode code: 204; };
          @route("/rejected") @patch op rejected(): { @statusCode code: 404; };
        }
      `,
      )
      .toEmitDiagnostics([{ code, message: syncMessage }, diagnostic("rejected", 404)]);
  });

  it("checks an overload that inherits its PATCH method", async () => {
    await tester
      .expect(
        patchFixture(
          `
        model NoContent { @statusCode code: 204; }
        @route("/widgets") @patch
        op original(@body input: string | int32): Ok | ErrorResponse;
        @overload(original)
        op /*specialized*/specialized(@body input: string): Ok | NoContent;
      `,
        ),
      )
      .toEmitDiagnostics(({ specialized }) => {
        const { pos, end } = getSourceLocation(specialized);
        return { code, message: syncMessage, pos, end };
      });
  });

  it.each(["ArmCustomPatchSync", "ArmCustomPatchAsync"])(
    "accepts the standard %s template",
    async (template) => {
      await tester
        .expect(
          `
          ${resource}
          @armResourceOperations interface Widgets {
            update is ${template}<Widget>;
          }
        `,
        )
        .toBeValid();
    },
  );

  it.each([
    ["synchronous", "ArmCustomPatchSync<Widget, Response = ArmNoContentResponse>", syncMessage],
    [
      "long-running",
      'ArmCustomPatchAsync<Widget, Response = ArmAcceptedLroResponse<"Accepted", ArmLroLocationHeader<FinalResult = Widget>>>',
      lroMessage,
    ],
  ])("rejects a customized %s PATCH template response", async (_, operation, message) => {
    await tester
      .expect(
        `
        ${resource}
        @armResourceOperations interface Widgets {
          update is ${operation};
        }
      `,
      )
      .toEmitDiagnostics({ code, message });
  });
});

describe("ARM resource response codes", () => {
  const diagnosticCode = "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes";
  const deleteSyncMessage =
    "Synchronous delete operations must have 200 and 204 responses. They must not have any other response codes. Consider using the 'ArmResourceDeleteSync' template.";
  const deleteAsyncMessage =
    "Long-running delete operations must have a 202 response without a body and a 204 response. They must not have any other response codes. Consider using the 'ArmResourceDeleteWithoutOkAsync' template.";
  const putMessage =
    "Put operations must have 200 and 201 responses. They must not have any other response codes.";
  const postSyncMessage =
    "Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.";
  const postAsyncMessage =
    "Long-running post operations must have a 202 response without a body and may have a 200 response with a body. They must not have any other response codes.";

  const employee = `
    @armProviderNamespace
    namespace Microsoft.Contoso;
    model Employee is ProxyResource<{}> { ...ResourceNameParameter<Employee>; }
  `;

  const lroPost = (finalResponse: string, acceptedBody = "") => `${employee}
    model PollingStatus { @Azure.Core.lroStatus statusValue: "Succeeded" | "Canceled" | "Failed"; }
    @armResourceOperations
    interface Employees {
      @get getStatus(...KeysOf<Employee>, @path @segment("statuses") statusId: string): PollingStatus | ErrorResponse;
      @Azure.Core.pollingOperation(Employees.getStatus, {employeeName: Azure.Core.RequestParameter<"employeeName">, statusId: Azure.Core.ResponseProperty<"operationId">})
      @post @armResourceAction(Employee)
      /*hire*/hire(...KeysOf<Employee>): {
        @statusCode _: 202;
        @header("x-ms-operation-id") operationId: string;
        ${acceptedBody}
      } | ${finalResponse};
    }
  `;

  it("accepts synchronous DELETE, PUT, and POST responses without a default error", async () => {
    await tester
      .expect(
        `${header}
        @route("/delete") @delete op remove():
          { @statusCode _: 200; } | { @statusCode _: 204; };
        @route("/put") @put op replace():
          { @statusCode _: 200; } | { @statusCode _: 201; };
        @route("/post-with-body") @post op action(): { @statusCode _: 200; };
        @route("/post-no-content") @post op actionWithoutContent(): { @statusCode _: 204; };
        `,
      )
      .toBeValid();
  });

  it("rejects incomplete DELETE and PUT responses and mixed synchronous POST codes", async () => {
    await tester
      .expect(
        `${header}
        @route("/delete") @delete op /*remove*/remove(): { @statusCode _: 200; };
        @route("/put") @put op /*replace*/replace(): { @statusCode _: 200; };
        @route("/post") @post op /*action*/action():
          { @statusCode _: 200; } | { @statusCode _: 204; };
        `,
      )
      .toEmitDiagnostics(({ remove, replace, action }) => [
        {
          code: diagnosticCode,
          message: deleteSyncMessage,
          pos: getSourceLocation(remove).pos,
          end: getSourceLocation(remove).end,
        },
        {
          code: diagnosticCode,
          message: putMessage,
          pos: getSourceLocation(replace).pos,
          end: getSourceLocation(replace).end,
        },
        {
          code: diagnosticCode,
          message: postSyncMessage,
          pos: getSourceLocation(action).pos,
          end: getSourceLocation(action).end,
        },
      ]);
  });

  it.each([
    ["delete", "ArmResourceDeleteSync"],
    ["delete", "ArmResourceDeleteWithoutOkAsync"],
    ["createOrUpdate", "ArmResourceCreateOrUpdateAsync"],
    ["createOrUpdate", "ArmResourceCreateOrReplaceAsync"],
    ["createOrUpdate", "ArmResourceCreateOrReplaceSync"],
  ])("accepts the %s template %s", async (operation, template) => {
    await tester
      .expect(
        `${employee}
        @armResourceOperations interface Employees {
          ${operation} is ${template}<Employee>;
        }
        `,
      )
      .toBeValid();
  });

  it("rejects a long-running DELETE with a nonstandard 200 response", async () => {
    await tester
      .expect(
        `${employee}
        @armResourceOperations interface Employees {
          #suppress "deprecated" "test"
          /*deleteOp*/delete is ArmResourceDeleteAsync<Employee>;
        }
        `,
      )
      .toEmitDiagnostics(({ deleteOp }) => ({
        code: diagnosticCode,
        message: deleteAsyncMessage,
        pos: getSourceLocation(deleteOp).pos,
        end: getSourceLocation(deleteOp).end,
      }));
  });

  it("rejects a long-running DELETE whose 202 response has a body", async () => {
    await tester
      .expect(
        `${employee}
        model DeleteAcceptedBody {
          id: string;
        }
        @armResourceOperations interface Employees {
          /*deleteOp*/delete is ArmResourceDeleteWithoutOkAsync<
            Employee,
            Response =
              | (ArmDeleteAcceptedLroResponse & {
                  @bodyRoot
                  _: DeleteAcceptedBody;
                })
              | ArmDeletedNoContentResponse
          >;
        }
        `,
      )
      .toEmitDiagnostics(({ deleteOp }) => ({
        code: diagnosticCode,
        message: deleteAsyncMessage,
        pos: getSourceLocation(deleteOp).pos,
        end: getSourceLocation(deleteOp).end,
      }));
  });

  it("accepts a long-running POST without a 200 response", async () => {
    await tester
      .expect(
        `${employee}
        @armResourceOperations interface Employees {
          hire is ArmResourceActionNoResponseContentAsync<Employee, void>;
        }
        `,
      )
      .toBeValid();
  });

  it("rejects a long-running POST whose 202 response has a body", async () => {
    await tester
      .expect(lroPost("{ @statusCode _: 200; @body body: Employee; }", "@body body: Employee;"))
      .toEmitDiagnostics(({ hire }) => ({
        code: diagnosticCode,
        message: postAsyncMessage,
        pos: getSourceLocation(hire).pos,
        end: getSourceLocation(hire).end,
      }));
  });

  it("rejects an extra status on a long-running POST", async () => {
    await tester
      .expect(lroPost("{ @statusCode _: 203; @body body: Employee; }"))
      .toEmitDiagnostics(({ hire }) => ({
        code: diagnosticCode,
        message: postAsyncMessage,
        pos: getSourceLocation(hire).pos,
        end: getSourceLocation(hire).end,
      }));
  });

  it("rejects an invalid multipart POST response", async () => {
    await tester
      .expect(
        `${header}
        @post op /*action*/action(): {
          @statusCode _: 203;
          @header contentType: "multipart/mixed";
          @multipartBody result: [HttpPart<string>];
        };
        `,
      )
      .toEmitDiagnostics(({ action }) => ({
        code: diagnosticCode,
        message: postSyncMessage,
        pos: getSourceLocation(action).pos,
        end: getSourceLocation(action).end,
      }));
  });

  it("accepts a long-running POST whose 200 response has multiple content-type variants", async () => {
    await tester
      .expect(
        lroPost(`{ @statusCode _: 200; @body body: Employee; }
          | { @statusCode _: 200; @header contentType: "application/xml"; @body body: string; }`),
      )
      .toBeValid();
  });

  it("rejects a long-running POST mixing 200 variants with and without a body", async () => {
    await tester
      .expect(
        lroPost(`{ @statusCode _: 200; @body body: Employee; }
          | { @statusCode _: 200; @header("x-ms-marker") marker: string; }`),
      )
      .toEmitDiagnostics({
        code: diagnosticCode,
        message: postAsyncMessage,
        target: "hire",
      });
  });

  it("applies the DELETE policy to any DELETE operation in a service", async () => {
    await tester
      .expect(
        `${employee}
        @armResourceOperations
        interface Employees {
          @delete @armResourceAction(Employee)
          @segment("revoke")
          revoke(...KeysOf<Employee>): { @statusCode _: 204; };
        }
        `,
      )
      .toEmitDiagnostics({
        code: diagnosticCode,
        message: deleteSyncMessage,
        target: "revoke",
      });
  });

  it("ignores DELETE, PUT, and POST outside services", async () => {
    await tester
      .expect(
        `
        @service namespace Service {}
        @route("/a") @delete op remove(): { @statusCode _: 404; };
        @route("/b") @put op replace(): { @statusCode _: 201; };
        @route("/c") @post op action(): { @statusCode _: 500; };
        `,
      )
      .toBeValid();
  });

  it("accepts a single-value status code range on a resource DELETE", async () => {
    await tester
      .expect(
        `${employee}
        @armResourceOperations
        interface Employees {
          @armResourceDelete(Employee)
          delete(...ApiVersionParameter): { @minValue(200) @maxValue(200) @statusCode _: int32; }
            | { @statusCode _: 204; };
        }
        `,
      )
      .toBeValid();
  });
});
