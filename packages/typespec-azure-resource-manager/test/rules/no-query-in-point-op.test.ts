import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";
import { noQueryInPointOpRule } from "../../src/rules/no-query-in-point-op.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    noQueryInPointOpRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const service = `
  @service(#{ title: "Test Service" })
  namespace Microsoft.TestService;

  model ResourceInstanceParameters {
    @path subscriptionId: string;
    @path resourceGroupName: string;
    @path widgetName: string;
    @query("api-version") apiVersion: string;
  }
`;

const pointPath =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.TestService/widgets/{widgetName}";

it("emits for extra query parameters on top-level GET, PUT, PATCH, and DELETE operations", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}")
        interface Widgets {
          @get get(...ResourceInstanceParameters, @query expand?: string): void;
          @put createOrUpdate(...ResourceInstanceParameters, @query modeHint?: string): void;
          @patch update(...ResourceInstanceParameters, @query patchMode?: string): void;
          @delete delete(...ResourceInstanceParameters, @query deleteMode?: string): void;
        }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'modeHint' should be removed. Point operation 'put' MUST not have query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'patchMode' should be removed. Point operation 'patch' MUST not have query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'deleteMode' should be removed. Point operation 'delete' MUST not have query parameters other than api-version.",
      },
    ]);
});

it("emits for extra query parameters on nested point GET and PUT operations", async () => {
  await tester
    .expect(
      `
        ${service}

        model NestedResourceInstanceParameters is ResourceInstanceParameters {
          @path gadgetName: string;
        }

        @route("${pointPath}/gadgets/{gadgetName}")
        interface Gadgets {
          @get get(...NestedResourceInstanceParameters, @query expand?: string): void;
          @put createOrUpdate(
            ...NestedResourceInstanceParameters,
            @query validationMode?: string,
          ): void;
        }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'validationMode' should be removed. Point operation 'put' MUST not have query parameters other than api-version.",
      },
    ]);
});

it("emits one diagnostic for each extra query parameter", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}")
        @get
        op get(
          ...ResourceInstanceParameters,
          @query expand?: string,
          @query view?: string,
        ): void;
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'view' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      },
    ]);
});

it("classifies a GET operation by point-path shape regardless of its authoring template", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}/sprockets/{sprocketName}")
        @get
        op getSprocket(
          ...ResourceInstanceParameters,
          @path sprocketName: string,
          @query("$expand") expand?: string,
        ): void;
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
      message:
        "Query parameter '$expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
    });
});

it("allows point operations whose only query parameter is api-version", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}")
        interface Widgets {
          @get get(...ResourceInstanceParameters): void;
          @put createOrUpdate(...ResourceInstanceParameters): void;
          @patch update(...ResourceInstanceParameters): void;
          @delete delete(...ResourceInstanceParameters): void;
        }
      `,
    )
    .toBeValid();
});

it("allows query parameters on collection operations", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.TestService/widgets")
        @get
        op list(
          @path subscriptionId: string,
          @path resourceGroupName: string,
          @query("api-version") apiVersion: string,
          @query nameFilter?: string,
        ): void;
      `,
    )
    .toBeValid();
});

it("allows query parameters on list-shaped read paths", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}/{recordType}")
        @get
        op listByType(
          ...ResourceInstanceParameters,
          @path recordType: string,
          @query top?: int32,
        ): void;
      `,
    )
    .toBeValid();
});

it("allows query parameters on providerless DELETE operations", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}")
        @delete
        op deleteResourceGroup(
          @path subscriptionId: string,
          @path resourceGroupName: string,
          @query forceDeletionTypes?: string,
        ): void;
      `,
    )
    .toBeValid();
});

it("reports an extra query parameter once for a project operation template alias", async () => {
  await tester
    .expect(
      `
        ${service}

        model ExtraParameters {
          /*target*/@query("$expand") expand?: string;
        }

        @route("${pointPath}")
        @get
        op Read<Extra extends {}>(...ResourceInstanceParameters, ...Extra): void;

        op getWidget is Read<ExtraParameters>;
      `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
      severity: "warning",
      message:
        "Query parameter '$expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      pos: result.pos.target.pos,
    }));
});

it("checks an exposed operation inherited from a generic interface", async () => {
  await tester
    .expect(
      `
        ${service}

        model ExtraParameters {
          /*target*/@query expand?: string;
        }

        interface Reads<Extra extends {}> {
          @get read(...ResourceInstanceParameters, ...Extra): void;
        }

        @route("${pointPath}")
        interface Widgets extends Reads<ExtraParameters> {}
      `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
      severity: "warning",
      message:
        "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      pos: result.pos.target.pos,
    }));
});

it("reports an extra query parameter once for an ArmResourceRead alias", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace
        namespace Microsoft.TestService;

        model Widget is TrackedResource<WidgetProperties> {
          ...ResourceNameParameter<Widget>;
        }

        model WidgetProperties {}

        model ExtraReadParameters {
          /*target*/@query expand?: string;
        }

        @armResourceOperations
        interface Widgets {
          get is ArmResourceRead<Widget, Parameters = ExtraReadParameters>;
        }
      `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
      severity: "warning",
      message:
        "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
      pos: result.pos.target.pos,
    }));
});

it("retains a diagnostic per direct endpoint sharing one query parameter", async () => {
  await tester
    .expect(
      `
        ${service}

        model ExtraParameters {
          /*target*/@query expand?: string;
        }

        @route("${pointPath}")
        @get
        op getWidget(...ResourceInstanceParameters, ...ExtraParameters): void;

        @route("${pointPath}/gadgets/{gadgetName}")
        @get
        op getGadget(
          ...ResourceInstanceParameters,
          @path gadgetName: string,
          ...ExtraParameters,
        ): void;
      `,
    )
    .toEmitDiagnostics((result) => [
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
        pos: result.pos.target.pos,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
        pos: result.pos.target.pos,
      },
    ]);
});

it("retains a diagnostic per alias sharing one operation template instantiation", async () => {
  await tester
    .expect(
      `
        ${service}

        model ExtraParameters {
          /*target*/@query expand?: string;
        }

        @route("${pointPath}")
        @get
        op Read<Extra extends {}>(...ResourceInstanceParameters, ...Extra): void;

        @route("/first")
        interface FirstWidgets {
          read is Read<ExtraParameters>;
        }

        @route("/second")
        interface SecondWidgets {
          read is Read<ExtraParameters>;
        }
      `,
    )
    .toEmitDiagnostics((result) => [
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
        pos: result.pos.target.pos,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-point-op",
        message:
          "Query parameter 'expand' should be removed. Point operation 'get' MUST not have query parameters other than api-version.",
        pos: result.pos.target.pos,
      },
    ]);
});

it("allows a project operation template alias with only api-version", async () => {
  await tester
    .expect(
      `
        ${service}

        @route("${pointPath}")
        @get
        op Read<Parameters extends {}>(...Parameters): void;

        op getWidget is Read<ResourceInstanceParameters>;
      `,
    )
    .toBeValid();
});
