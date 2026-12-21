import {
  createLinterRuleTester,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { Tester } from "#test/tester.js";

import { useStandardOperationsResponseRule } from "../../src/rules/use-standard-operations-response.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    useStandardOperationsResponseRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const diagnostic = {
  code: "@azure-tools/typespec-azure-resource-manager/use-standard-operations-response",
  message: useStandardOperationsResponseRule.messages.default,
};

const armNamespaceHeader = `
  @armProviderNamespace
  @service
  @armCommonTypesVersion(CommonTypes.Versions.v5)
  namespace Microsoft.Contoso;
`;

it("accepts the standard Azure.ResourceManager.Operations interface", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        interface Operations extends Azure.ResourceManager.Operations {}
      `,
    )
    .toBeValid();
});

it("accepts Legacy.Operations with ArmResponse<CommonTypes.OperationListResult>", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<CommonTypes.OperationListResult>> {}
      `,
    )
    .toBeValid();
});

it("accepts aliases, explicit @body wrappers, and direct returns of CommonTypes.OperationListResult", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        alias StandardOperations = CommonTypes.OperationListResult;

        model WrappedResponse {
          @statusCode statusCode: 200;
          @header("x-ms-request-id") requestId?: string;
          @body body: StandardOperations;
        }

        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listOperations(): WrappedResponse | ErrorResponse;
      `,
    )
    .toBeValid();

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listOperationsDirect(): CommonTypes.OperationListResult | ErrorResponse;
      `,
    )
    .toBeValid();
});

it("reports custom models even when they match the OperationListResult shape", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomDisplay {
          provider?: string;
          resource?: string;
          operation?: string;
          description?: string;
        }

        model CustomOperation {
          name?: string;
          isDataAction?: boolean;
          display?: CustomDisplay;
        }

        model CustomOperationListResult {
          @pageItems
          value?: CustomOperation[];
          @nextLink
          nextLink?: string;
        }

        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<CustomOperationListResult>> {}
      `,
    )
    .toEmitDiagnostics(diagnostic);
});

it("reports custom models missing required OperationListResult properties (doc incorrect example)", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomOperation {
          name?: string;
        }

        model CustomOperationListResult is Azure.Core.Page<CustomOperation>;

        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<CustomOperationListResult>> {}
      `,
    )
    .toEmitDiagnostics(diagnostic);
});

it("reports copies, spreads, and same-named models outside Azure.ResourceManager.CommonTypes", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CopiedOperationListResult is CommonTypes.OperationListResult;

        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<CopiedOperationListResult>> {}
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model SpreadOperationListResult {
          ...CommonTypes.OperationListResult;
        }

        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<SpreadOperationListResult>> {}
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model OperationListResult {
          ...CommonTypes.OperationListResult;
        }

        interface Operations
          extends Azure.ResourceManager.Legacy.Operations<ArmResponse<OperationListResult>> {}
      `,
    )
    .toEmitDiagnostics(diagnostic);
});

it("reports missing 200 responses, empty 200 bodies, and mixed standard/custom 200 unions", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listNoContent(): NoContentResponse | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model EmptyOk {
          @statusCode statusCode: 200;
        }

        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listEmptyOk(): EmptyOk | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomResult {
          value?: string[];
        }

        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listMixed(): ArmResponse<CommonTypes.OperationListResult> | ArmResponse<CustomResult> | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomResult {
          value?: string[];
        }

        model CustomSuccessRange {
          @statusCode @minValue(200) @maxValue(299) statusCode: int32;
          @body body: CustomResult;
        }

        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listMixedRange(): ArmResponse<CommonTypes.OperationListResult> | CustomSuccessRange | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);
});

it("matches case-insensitive paths, multi-dot providers, and @sharedRoute operations", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomResult {
          value?: string[];
        }

        @route("/Providers/Microsoft.Contoso.Sub/Operations")
        @get
        op listCaseInsensitive(): ArmResponse<CustomResult> | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);

  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomResult {
          value?: string[];
        }

        @sharedRoute
        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listSharedA(@query mode: "a"): ArmResponse<CommonTypes.OperationListResult> | ErrorResponse;

        @sharedRoute
        @route("/providers/Microsoft.Contoso/operations")
        @get
        op listSharedB(@query mode: "b"): ArmResponse<CustomResult> | ErrorResponse;
      `,
    )
    .toEmitDiagnostics(diagnostic);
});

it("ignores non-GET operations and non-tenant or differently shaped paths", async () => {
  await tester
    .expect(
      `
        ${armNamespaceHeader}
        model CustomResult {
          value?: string[];
        }

        @route("/providers/Microsoft.Contoso/operations")
        @post
        op postOperations(): ArmResponse<CustomResult> | ErrorResponse;

        @route("/providers/Microsoft.Contoso/operations/{operationId}")
        @get
        op getOperation(@path operationId: string): ArmResponse<CustomResult> | ErrorResponse;

        @route("/providers/Microsoft.Contoso/operations/status")
        @get
        op getOperationsStatus(): ArmResponse<CustomResult> | ErrorResponse;

        @route("/providers/Microsoft.Contoso/locations/{location}/operations")
        @get
        op listLocationOperations(@path location: string): ArmResponse<CustomResult> | ErrorResponse;

        @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/operations")
        @get
        op listResourceGroupOperations(
          @path subscriptionId: string,
          @path resourceGroupName: string,
        ): ArmResponse<CustomResult> | ErrorResponse;

        @route("/providers/Microsoft.Contoso/otherOperations")
        @get
        op listOtherOperations(): ArmResponse<CustomResult> | ErrorResponse;

        @route("/operations")
        @get
        op listRootOperations(): ArmResponse<CustomResult> | ErrorResponse;
      `,
    )
    .toBeValid();
});
