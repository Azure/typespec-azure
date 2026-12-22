import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { noQueryInPostRule } from "../../src/rules/no-query-in-post.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    noQueryInPostRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("emits a warning for an ARM POST resource action with an extra query parameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model Widget is TrackedResource<{}> {
        ...ResourceNameParameter<Widget>;
      }

      model ActionRequest {
        value: string;
      }

      model ActionResponse {
        result: string;
      }

      model ActionParameters {
        @query mode?: string;
      }

      @armResourceOperations
      interface Widgets {
        doAction is ArmResourceActionSync<
          Widget,
          ActionRequest,
          ActionResponse,
          Parameters = ActionParameters
        >;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
      message:
        "Query parameter 'mode' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.",
    });
});

it("emits a warning for each extra query parameter on an ARM POST operation", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model Widget is TrackedResource<{}> {
        ...ResourceNameParameter<Widget>;
      }

      model ActionRequest {
        value: string;
      }

      model ActionResponse {
        result: string;
      }

      model ActionParameters {
        @query mode?: string;
        @query format?: string;
      }

      @armResourceOperations
      interface Widgets {
        doAction is ArmResourceActionSync<
          Widget,
          ActionRequest,
          ActionResponse,
          Parameters = ActionParameters
        >;
      }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
        message:
          "Query parameter 'mode' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
        message:
          "Query parameter 'format' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.",
      },
    ]);
});

it("emits a warning for a non-resource ARM POST operation with an extra query parameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model SearchResponse {
        values: string[];
      }

      interface Searches {
        @route("/providers/Microsoft.Contoso/search")
        @post
        search(
          ...ApiVersionParameter,
          @query("$filter") filter?: string,
        ): ArmResponse<SearchResponse> | ErrorResponse;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
      message:
        "Query parameter '$filter' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.",
    });
});

it("emits a warning when the api-version query parameter uses different casing", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model SearchResponse {
        values: string[];
      }

      interface Searches {
        @route("/providers/Microsoft.Contoso/search")
        @post
        search(
          @query("API-Version") apiVersion: string,
        ): ArmResponse<SearchResponse> | ErrorResponse;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
      message:
        "Query parameter 'API-Version' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.",
    });
});

it("does not emit a warning for non-ARM POST operations", async () => {
  await tester
    .expect(
      `
      namespace Contoso;

      model ActionRequest {
        value: string;
      }

      model ActionResponse {
        result: string;
      }

      @route("/widgets")
      @post
      op doAction(
        @query mode?: string,
        @body body: ActionRequest,
      ): ActionResponse;
      `,
    )
    .toBeValid();
});

const queryDiagnostic = (name: string) => ({
  code: "@azure-tools/typespec-azure-resource-manager/no-query-in-post",
  severity: "warning" as const,
  message: `Query parameter '${name}' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.`,
});

it("reports a project-local POST template alias once at the authored parameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model ExtraParameters {
        /*target*/@query mode?: string;
      }

      @post
      op Submit<Extra extends {}>(...ApiVersionParameter, ...Extra): void;

      @route("/providers/Microsoft.Contoso/submit")
      op submit is Submit<ExtraParameters>;
      `,
    )
    .toEmitDiagnostics((x) => ({ ...queryDiagnostic("mode"), pos: x.pos.target.pos }));
});

it("reports each invalid parameter of a POST template alias without duplicate warnings", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model ExtraParameters {
        /*mode*/@query mode?: string;
        /*filter*/@query("$filter") filter?: string;
      }

      @post
      op Submit<Extra extends {}>(...ApiVersionParameter, ...Extra): void;

      @route("/providers/Microsoft.Contoso/submit")
      op submit is Submit<ExtraParameters>;
      `,
    )
    .toEmitDiagnostics((x) => [
      { ...queryDiagnostic("mode"), pos: x.pos.mode.pos },
      { ...queryDiagnostic("$filter"), pos: x.pos.filter.pos },
    ]);
});

it("checks concrete POST operations inherited from generic interfaces", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model ExtraParameters {
        /*target*/@query mode?: string;
      }

      interface Submissions<Extra extends {}> {
        @post submit(...ApiVersionParameter, ...Extra): void;
      }

      @route("/providers/Microsoft.Contoso/submit")
      interface Widgets extends Submissions<ExtraParameters> {}
      `,
    )
    .toEmitDiagnostics((x) => ({ ...queryDiagnostic("mode"), pos: x.pos.target.pos }));
});

it("reports both direct POST endpoints sharing an authored parameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model ExtraParameters {
        /*target*/@query mode?: string;
      }

      @route("/providers/Microsoft.Contoso/first")
      @post
      op first(...ApiVersionParameter, ...ExtraParameters): void;

      @route("/providers/Microsoft.Contoso/second")
      @post
      op second(...ApiVersionParameter, ...ExtraParameters): void;
      `,
    )
    .toEmitDiagnostics((x) => [
      { ...queryDiagnostic("mode"), pos: x.pos.target.pos },
      { ...queryDiagnostic("mode"), pos: x.pos.target.pos },
    ]);
});

it("reports both POST aliases sharing a template instantiation", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model ExtraParameters {
        /*target*/@query mode?: string;
      }

      @post
      op Submit<Extra extends {}>(...ApiVersionParameter, ...Extra): void;

      @route("/providers/Microsoft.Contoso/first")
      op first is Submit<ExtraParameters>;

      @route("/providers/Microsoft.Contoso/second")
      op second is Submit<ExtraParameters>;
      `,
    )
    .toEmitDiagnostics((x) => [
      { ...queryDiagnostic("mode"), pos: x.pos.target.pos },
      { ...queryDiagnostic("mode"), pos: x.pos.target.pos },
    ]);
});

it("allows exact api-version on a project-local POST template alias", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @post
      op Submit<Parameters extends {}>(...Parameters): void;

      @route("/providers/Microsoft.Contoso/submit")
      op submit is Submit<ApiVersionParameter>;
      `,
    )
    .toBeValid();
});
