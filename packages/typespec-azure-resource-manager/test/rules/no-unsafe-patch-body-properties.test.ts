import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import {
  createLinterRuleTester,
  expectDiagnostics,
  t,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { noUnsafePatchBodyPropertiesRule } from "../../src/rules/no-unsafe-patch-body-properties.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await Tester.createInstance(),
    noUnsafePatchBodyPropertiesRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const service = `
  @Azure.ResourceManager.armProviderNamespace
  @service namespace Microsoft.TestService;
`;

const code = "@azure-tools/typespec-azure-resource-manager/no-unsafe-patch-body-properties";

const required = (path: string) => ({
  code,
  message: `Properties of a PATCH request body must not be required, property:${path}.`,
});

const defaultValue = (path: string) => ({
  code,
  message: `Properties of a PATCH request body must not have default value, property:${path}.`,
});

const missing = (path: string) => ({
  code,
  message: `The property '${path}' in the request body either does not appear in the resource model or is nested at the wrong level.`,
});

const incompatibleType = (path: string) => ({
  code,
  message: `The type of PATCH property '${path}' must be compatible with the resource property.`,
});

const missingBody = {
  code,
  message: "The PATCH operation must have a request body.",
};

const nonObjectBody = {
  code,
  message: "The request body of a PATCH must be a model with a subset of resource properties.",
};

const emptyBody = {
  code,
  message: "The PATCH request body must contain at least one updatable property.",
};

const immutable = (path: string) => ({
  code,
  message: `PATCH request body property '${path}' is immutable and must be excluded from PATCH input.`,
});

const visibility = (path: string) => ({
  code,
  message: `PATCH request body property '${path}' must use default visibility, or explicitly include Lifecycle.Update visibility.`,
});

const legacyPatch = `
  #suppress "@typespec/http/deprecated-implicit-optionality" "Exercise supported legacy PATCH optionality."
`;

const strictOptions = {
  compilerOptions: {
    parseOptions: { comments: true },
    linterRuleSet: {
      enable: {
        [code]: { strictArmPatch: true },
        "@azure-tools/typespec-azure-resource-manager/arm-resource-patch": true,
      },
    },
  },
};

describe("Commvault authored optionality", () => {
  let strictRunner: TesterInstance;
  const libraryFiles = {
    "node_modules/commvault-base/package.json": JSON.stringify({
      name: "commvault-base",
      version: "1.0.0",
      tspMain: "main.tsp",
    }),
    "node_modules/commvault-base/main.tsp": `
      import "@azure-tools/typespec-azure-resource-manager";
      using Azure.ResourceManager;
      namespace LiftrBase;
      model OfferDetails { publisherId: string; offerId: string; planId?: string; }
      model MarketplaceDetails {
        @visibility(Lifecycle.Read) subscriptionStatus?: string;
        offerDetails: OfferDetails;
      }
      model UserDetails { firstName?: string; lastName?: string; emailAddress?: string; }
      model BaseResourceProperties {
        @visibility(Lifecycle.Create, Lifecycle.Read, Lifecycle.Update)
        marketplace: MarketplaceDetails;
        user: UserDetails;
        @visibility(Lifecycle.Read) provisioningState?: string;
      }
    `,
  };
  const resource = `
    @armProviderNamespace namespace Microsoft.Commvault;
    model CloudAccountProperties is LiftrBase.BaseResourceProperties {
      @visibility(Lifecycle.Read) ssoUrl?: string;
      @visibility(Lifecycle.Create) roleAssignmentsOnCcaCreate?: string[];
    }
    model CloudAccount is TrackedResource<CloudAccountProperties> {
      ...ResourceNameParameter<CloudAccount>;
    }
  `;

  beforeEach(async () => {
    strictRunner = await Tester.files(libraryFiles).import("commvault-base").createInstance();
  });

  // Reduced from https://github.com/Azure/azure-rest-api-specs/blob/2f40414843c3098af00f7a2773c139d67363ce75/specification/liftrcommvault/Commvault.ContentStore.Management/main.tsp#L177-L224.
  it.each(["ArmResourcePatchAsync", "ArmResourcePatchSync"])(
    "reports inherited required Commvault fields hidden by %s implicit optionality",
    async (template) => {
      const [result, diagnostics] = await strictRunner.compileAndDiagnose(
        `${resource}
          @armResourceOperations interface CloudAccounts {
            /*update*/update is ${template}<CloudAccount, CloudAccountProperties>;
          }
        `,
        strictOptions,
      );
      expectDiagnostics(
        diagnostics,
        [
          "properties.marketplace",
          "properties.marketplace.offerDetails",
          "properties.marketplace.offerDetails.publisherId",
          "properties.marketplace.offerDetails.offerId",
          "properties.user",
        ].map((path) => ({ ...required(path), pos: result.pos.update.pos })),
      );
    },
  );

  it("accepts the explicit nested Commvault update-model correction", async () => {
    const [, diagnostics] = await strictRunner.compileAndDiagnose(
      `${resource}
        model CloudAccountUpdate {
          ...Foundations.ArmTagsProperty;
          properties?: {
            marketplace?: { offerDetails?: { publisherId?: string; offerId?: string; planId?: string; }; };
            user?: LiftrBase.UserDetails;
          };
        }
        @armResourceOperations interface CloudAccounts {
          update is ArmCustomPatchAsync<CloudAccount, PatchModel = CloudAccountUpdate>;
        }
      `,
      strictOptions,
    );
    expectDiagnostics(diagnostics, []);
  });
});

it.each([true, { strictArmPatch: false }, { strictArmPatch: true }])(
  "keeps strict ARM safety opt-in for existing configurations: %j",
  async (configured) => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
      model Properties { values: Record<{ name: string; enabled?: boolean = false; }>; }
      model Widget is ProxyResource<Properties> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        update is ArmResourcePatchSync<Widget, Properties>;
      }
    `,
      {
        compilerOptions: {
          linterRuleSet: {
            enable: {
              [code]: configured,
              "@azure-tools/typespec-azure-resource-manager/arm-resource-patch": true,
            },
          },
        },
      },
    );
    expectDiagnostics(
      diagnostics,
      typeof configured === "object" && configured.strictArmPatch
        ? [
            required("properties.values"),
            required("properties.values.*.name"),
            defaultValue("properties.values.*.enabled"),
          ]
        : [],
    );
  },
);

it.each([false, true])(
  "preserves the existing safety diagnostic ID and property suppression when both rules run: %s",
  async (suppressed) => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
      model Widget is ProxyResource<{ value?: string }> { ...ResourceNameParameter<Widget>; }
      model PatchProperties {
        ${suppressed ? `#suppress "${code}" "Published update contract."` : ""}
        value: string;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = { properties?: PatchProperties; }>;
      }
    `,
      {
        compilerOptions: {
          linterRuleSet: {
            enable: {
              [code]: true,
              "@azure-tools/typespec-azure-resource-manager/arm-resource-patch": true,
            },
          },
        },
      },
    );
    expectDiagnostics(diagnostics, suppressed ? [] : [required("properties.value")]);
  },
);

describe("ARM keyed-value safety", () => {
  it("checks required fields, defaults, and resource visibility inside dictionary values", async () => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
        model Value {
          name?: string;
          enabled?: boolean;
          @visibility(Lifecycle.Read) state?: string;
        }
        model Widget is ProxyResource<{ values?: Record<Value> }> {
          ...ResourceNameParameter<Widget>;
        }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = {
            properties?: { values?: Record<{
              name: string;
              enabled?: boolean = false;
              state?: string;
            }>; };
          }>;
        }
      `,
      strictOptions,
    );
    expectDiagnostics(diagnostics, [
      required("properties.values.*.name"),
      defaultValue("properties.values.*.enabled"),
      immutable("properties.values.*.state"),
    ]);
  });

  it("accepts a partial dictionary value without expanding type or layout policy", async () => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
        model Widget is ProxyResource<{
          values?: Record<{ name: string; @visibility(Lifecycle.Read) state: string; }>;
        }> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = {
            properties?: { values?: Record<{ name?: string; }>; };
          }>;
        }
      `,
      strictOptions,
    );
    expectDiagnostics(diagnostics, []);
  });

  it("terminates recursive dictionaries without skipping sibling safety findings", async () => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
        model Node { value?: string; children?: Record<Node>; }
        model PatchNode { value: string; children?: Record<PatchNode>; }
        model Widget is ProxyResource<{ first?: Record<Node>; second?: Record<Node> }> {
          ...ResourceNameParameter<Widget>;
        }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = {
            properties?: { first?: Record<PatchNode>; second?: Record<PatchNode>; };
          }>;
        }
      `,
      strictOptions,
    );
    expectDiagnostics(diagnostics, [
      required("properties.first.*.value"),
      required("properties.second.*.value"),
    ]);
  });

  it("preserves identity and sequence exceptions for otherwise unsafe dictionary values", async () => {
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `${service}
        model Value { name: string; enabled?: boolean = false; }
        model Widget is ProxyResource<{ items?: { values?: Record<Value> }[]; }> {
          ...ResourceNameParameter<Widget>;
          identity?: { values?: Record<Value>; };
        }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = {
            identity?: { values?: Record<Value>; };
            properties?: { items?: { values?: Record<Value> }[]; };
          }>;
        }
      `,
      strictOptions,
    );
    expectDiagnostics(diagnostics, []);
  });
});

describe("partial resource layout", () => {
  const resourceUnionModels = `
    model LocalConfig { kind: "local"; timeout?: int32; path?: string; }
    model RemoteConfig { kind: "remote"; timeout?: int32; endpoint?: string; }
  `;

  it.each(["ArmCustomPatchSync", "ArmCustomPatchAsync"])(
    "skips unsupported resource union descendants in %s",
    async (template) => {
      await tester
        .expect(
          `${service}${resourceUnionModels}
          model Widget is TrackedResource<{ config?: LocalConfig | RemoteConfig }> {
            @key("widgetName") @segment("widgets") @path name: string;
          }
          model WidgetPatch {
            tags?: Record<string>;
            properties?: { config?: { timeout?: int32; }; };
          }
          @armResourceOperations interface Widgets {
            update is ${template}<Widget, PatchModel = WidgetPatch>;
          }
        `,
        )
        .toBeValid();
    },
  );

  it.each(["LocalConfig", "LocalConfig | null"])(
    "retains resource layout comparison for %s",
    async (counterpart) => {
      await tester
        .expect(
          `${service}${resourceUnionModels}
          model Widget is TrackedResource<{ config?: ${counterpart} }> {
            @key("widgetName") @segment("widgets") @path name: string;
          }
          model WidgetPatch {
            tags?: Record<string>;
            properties?: { config?: { timeout?: int32; /*extra*/extra?: string; }; };
          }
          @armResourceOperations interface Widgets {
            update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
          }
        `,
        )
        .toEmitDiagnostics((x) => ({
          ...missing("properties.config.extra"),
          pos: x.pos.extra.pos,
        }));
    },
  );

  it("retains safety checks and recursion under unsupported resource unions", async () => {
    await tester
      .expect(
        `${service}
        model Left { timeout?: int32; }
        model Right { timeout?: int32; other?: string; }
        model Config {
          /*timeout*/timeout: int32;
          /*enabled*/enabled?: boolean = false;
          /*created*/@visibility(Lifecycle.Create) created?: string;
          next?: Config;
        }
        @parameterVisibility(Lifecycle.Create) @patch
        op update(@body body: {
          properties?: {
            config?: Config;
            /*provisioningState*/provisioningState?: string;
          };
        }): { properties: Left | Right };
      `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("properties.config.timeout"), pos: x.pos.timeout.pos },
        { ...defaultValue("properties.config.enabled"), pos: x.pos.enabled.pos },
        { ...visibility("properties.config.created"), pos: x.pos.created.pos },
        { ...immutable("properties.provisioningState"), pos: x.pos.provisioningState.pos },
      ]);
  });

  it("keeps genuinely absent resource descendants beside an unsupported union", async () => {
    await tester
      .expect(
        `${service}${resourceUnionModels}
        model Patch {
          properties?: {
            config?: { timeout?: int32; };
            absent?: { /*timeout*/timeout?: int32; };
          };
        }
        @patch op update(@body body: Patch):
          { properties: { config: LocalConfig | RemoteConfig } };
      `,
      )
      .toEmitDiagnostics((x) => ({
        ...missing("properties.absent.timeout"),
        pos: x.pos.timeout.pos,
      }));
  });

  it("compares nullable input and resource models without requiring omitted fields", async () => {
    await tester
      .expect(
        `${service}
        model Resource { details: { value: string; omitted: string } | null; }
        model Partial { details?: { value?: string } | null; }
        @route("/valid") @patch op valid(@body body: Partial | null): Resource;
        @route("/invalid") @patch op invalid(@body body: {
          details?: { value?: string; /*extra*/extra?: string } | null;
        } | null): Resource;
      `,
      )
      .toEmitDiagnostics((x) => ({ ...missing("details.extra"), pos: x.pos.extra.pos }));
  });
  it("checks explicit JSON fields and array-item fields instead of treating them as transport", async () => {
    await tester
      .expect(
        `${service}
      model Resource {
        #suppress "@typespec/http/metadata-ignored" "Explicit JSON response property."
        @header extra?: string;
      }
      @route("/response") @patch
      op updateResponse(@body body: { extra?: string }): { @body body: Resource };
      @route("/array") @patch
      op updateArray(@bodyRoot body: { items?: { extra?: string }[] }): { items: Resource[] };

      model Patch {
        /*location*/#suppress "@typespec/http/metadata-ignored" "Explicit JSON body property."
        @header location?: string;
        /*value*/#suppress "@typespec/http/metadata-ignored" "Explicit JSON body property."
        @header value: string = "fixed";
      }
      @route("/request") @patch
      op updateRequest(@body body: Patch):
        { @visibility(Lifecycle.Read) location: string; value: string };
    `,
      )
      .toEmitDiagnostics((x) => [
        { ...immutable("location"), pos: x.pos.location.pos },
        { ...required("value"), pos: x.pos.value.pos },
        { ...defaultValue("value"), pos: x.pos.value.pos },
      ]);
  });
  it("allows partial resource layouts with compatible types", async () => {
    await tester
      .expect(
        `${service}
      model Resource { required: string; properties: { value: int32; omitted: string; }; }
      @patch op update(@body body: { properties?: { value?: int32 } }): Resource;
    `,
      )
      .toBeValid();
  });

  it.each([
    ["extra?: string;", "extra"],
    ["value?: string;", "value"],
    ["properties?: { extra?: string; };", "properties.extra"],
    ["extra?: { nested?: { leaf?: string } };", "extra.nested.leaf"],
  ])("reports missing or incorrectly nested layout: %s", async (properties, path) => {
    await tester
      .expect(
        `${service}
      @patch op update(@body body: { ${properties} }):
        { properties: { value: string; } };
    `,
      )
      .toEmitDiagnostics(missing(path));
  });

  it("matches encoded names and inherited overrides, including never", async () => {
    await tester
      .expect(
        `${service}
      model Base { @encodedName("application/json", "old") value?: string; removed?: string; }
      model Patch extends Base {
        @encodedName("application/json", "wire") value?: string;
        removed?: never;
      }
      model Middle extends Patch {}
      @patch op update(@body body: Middle): { wire: string };
    `,
      )
      .toBeValid();
  });

  it("does not let a never declaration hide an unrelated inherited encoded property", async () => {
    await tester
      .expect(
        `${service}
      model Base { @encodedName("application/json", "wire") present?: string; }
      model Patch extends Base { @encodedName("application/json", "wire") removed?: never; }
      @patch op update(@body body: Patch): { value: string };
    `,
      )
      .toEmitDiagnostics(missing("wire"));
  });

  it("filters transport fields before matching encoded PATCH and resource properties", async () => {
    await tester
      .expect(
        `${service}
        model PatchBase { /*actual*/@encodedName("application/json", "wire") actual: string; }
        model Patch extends PatchBase {
          @header @encodedName("application/json", "wire") transport?: string;
        }
        @route("/input") @patch op updateInput(@bodyRoot body: Patch): void;

        model ResourceBase {
          @encodedName("application/json", "wire") actual?: string;
          @visibility(Lifecycle.Read) @encodedName("application/json", "locked") lockedValue?: string;
        }
        model Resource extends ResourceBase {
          @header @encodedName("application/json", "wire") transport?: string;
          @header @encodedName("application/json", "locked") lockedTransport?: string;
          @header extra?: string;
          value?: string;
        }
        @TypeSpec.Rest.updatesResource(Resource) @patch
        @route("/resource")
        op updateResource(@body body: {
          wire?: string;
          /*locked*/locked?: string;
          /*extra*/extra?: string;
        }): Resource;
      `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("wire"), pos: x.pos.actual.pos },
        { ...immutable("locked"), pos: x.pos.locked.pos },
        { ...missing("extra"), pos: x.pos.extra.pos },
      ]);
  });

  it("chooses inherited encoded fields independently for each operation visibility", async () => {
    await tester
      .expect(
        `${service}
          model Base { @encodedName("application/json", "wire") actual: string; }
          model Patch extends Base {
            @visibility(Lifecycle.Read) @encodedName("application/json", "wire") output?: string;
          }
          @route("/ordinary") @patch op ordinary(@body body: Patch): void;
          @route("/read") @parameterVisibility(Lifecycle.Read) @patch op read(@body body: Patch): void;
        `,
      )
      .toEmitDiagnostics([required("wire"), visibility("wire")]);
  });

  it.each(["Read", "Create", "Update", "Query"])(
    "checks resource members with %s visibility",
    async (lifecycle) => {
      const expectation = tester.expect(
        `${service}
        model Resource { details: { @visibility(Lifecycle.${lifecycle}) value?: string; }; }
        @patch op update(@body body: { details?: { value?: string } }): Resource;
      `,
      );
      if (lifecycle === "Update") await expectation.toBeValid();
      else await expectation.toEmitDiagnostics(immutable("details.value"));
    },
  );

  it("does not select a conflicting encoded resource member by declaration order", async () => {
    await tester
      .expect(
        `${service}
        model Base {
          @encodedName("application/json", "wire")
          @visibility(Lifecycle.Read) readable?: { good?: string };
        }
        model Resource extends Base {
          @encodedName("application/json", "wire")
          @visibility(Lifecycle.Query) queryOnly?: { other?: string };
        }
        @patch op update(@body body: {
          wire?: { /*good*/good: string };
          /*extra*/extra?: string;
        }): Resource;
      `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("wire.good"), pos: x.pos.good.pos },
        { ...missing("extra"), pos: x.pos.extra.pos },
      ]);
  });

  it("allows named PATCH keys through the resource Record indexer", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: { tags?: { owner?: string } }): { tags: Record<string> };
      `,
      )
      .toBeValid();
  });

  it("does not infer a resource from a response without a readable body", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: { value?: string }):
          { @visibility(Lifecycle.Query) value: string };
      `,
      )
      .toBeValid();
  });

  it("reports layout rather than resource visibility when response filtering removes the member", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: { value?: string }):
          { sentinel: string; @visibility(Lifecycle.Query) value: string };
      `,
      )
      .toEmitDiagnostics(missing("value"));
  });

  it("checks required fields, defaults, and visibility on Record-permitted keys", async () => {
    await tester
      .expect(
        `${service}
        @parameterVisibility(Lifecycle.Create) @patch
        op update(@body body: {
          tags?: { owner: string; enabled?: boolean = false;
            @visibility(Lifecycle.Create) created?: string; };
        }): { tags: Record<unknown> };
      `,
      )
      .toEmitDiagnostics([
        required("tags.owner"),
        defaultValue("tags.enabled"),
        visibility("tags.created"),
      ]);
  });

  it("retains named-member layout checks on an open resource model", async () => {
    await tester
      .expect(
        `${service}
        model Resource extends Record<unknown> { details: { known: string }; }
        @patch op update(@body body: { details?: { extra?: string } }): Resource;
      `,
      )
      .toEmitDiagnostics(missing("details.extra"));
  });

  it("reports a resource property hidden by an inherited never override", async () => {
    await tester
      .expect(
        `${service}
      model Base { extra?: string; }
      model Removed extends Base { extra?: never; }
      model Resource extends Removed {}
      @patch op update(@body body: { extra?: string }): Resource;
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });

  it("targets the authored encoded nested property", async () => {
    await tester
      .expect(
        `${service}
      model Patch { @encodedName("application/json", "bag") details?: {
        /*extra*/@encodedName("application/json", "wire") extra?: string;
      }; }
      @patch op update(@body body: Patch): { bag: {} };
    `,
      )
      .toEmitDiagnostics((x) => ({ ...missing("bag.wire"), pos: x.pos.extra.pos }));
  });

  it("compares a shared nested model against every resource counterpart", async () => {
    await tester
      .expect(
        `${service}
      model Shared { value?: string; extra?: string; }
      @patch op update(@body body: { first?: Shared; second?: Shared; }):
        { first: { value: string }; second: { extra: string }; };
    `,
      )
      .toEmitDiagnostics([missing("first.extra"), missing("second.value")]);
  });

  it("keeps sibling paths even when resource counterparts and source targets are shared", async () => {
    await tester
      .expect(
        `${service}
      model Shared { extra?: string; }
      model Resource {}
      @patch op update(@body body: { first?: Shared; second?: Shared; }):
        { first: Resource; second: Resource; };
    `,
      )
      .toEmitDiagnostics([missing("first.extra"), missing("second.extra")]);
  });
});

describe("lifecycle visibility and effective input", () => {
  it("matches inherited encoded input to resource visibility", async () => {
    await tester
      .expect(
        `${service}
        model Base { @encodedName("application/json", "location") region?: string; }
        model Patch extends Base {}
        @patch op update(@body body: Patch): { @visibility(Lifecycle.Read) location: string };
      `,
      )
      .toEmitDiagnostics(immutable("location"));
  });
  it("preserves ARM reserved-field checks without a resource counterpart", async () => {
    await tester
      .expect(
        `${service}
      @patch op update(@body body: {
        id?: string; name?: string; type?: string; location?: string;
        properties?: { provisioningState?: string };
      }): void;
    `,
      )
      .toEmitDiagnostics([
        immutable("id"),
        immutable("name"),
        immutable("type"),
        immutable("location"),
        immutable("properties.provisioningState"),
      ]);
  });

  it("checks encoded resource visibility and reports reserved fields only once", async () => {
    await tester
      .expect(
        `${service}
      model Patch {
        @encodedName("application/json", "properties") bag?: {
          @encodedName("application/json", "provisioningState") state?: string;
          ordinary?: string;
        };
        provisioningState?: string;
      }
      model Resource {
        properties: {
          @visibility(Lifecycle.Read) provisioningState: string;
          @visibility(Lifecycle.Read) ordinary: string;
        };
        provisioningState: string;
      }
      @patch op update(@body body: Patch): Resource;
    `,
      )
      .toEmitDiagnostics([
        immutable("properties.provisioningState"),
        immutable("properties.ordinary"),
      ]);
  });

  it("excludes Read/Create properties and descendants from ordinary PATCH", async () => {
    await tester
      .expect(
        `${service}
      model Patch {
        @visibility(Lifecycle.Read, Lifecycle.Create) location: string = "west";
        @visibility(Lifecycle.Read, Lifecycle.Create) ignored: { required: string; enabled?: boolean = false; };
        value?: string;
      }
      @patch op update(@body body: Patch): { value: string };
    `,
      )
      .toBeValid();
  });

  it("does not let an unrelated Read/Query field change existing warnings", async () => {
    await tester
      .expect(
        `${service}
        model Patch {
          @visibility(Lifecycle.Read) id: string = "server";
          @visibility(Lifecycle.Create) creator?: string;
          value: string;
          @visibility(Lifecycle.Read, Lifecycle.Query) unrelated?: string;
        }
        @patch op update(@body body: Patch): void;
      `,
      )
      .toEmitDiagnostics(required("value"));
  });

  it("checks exposed non-Update Create input", async () => {
    await tester
      .expect(
        `${service}
      model Patch { @visibility(Lifecycle.Create) location?: string; }
      @parameterVisibility(Lifecycle.Create) @patch op update(@body body: Patch): void;
    `,
      )
      .toEmitDiagnostics([immutable("location"), visibility("location")]);
  });

  it("does not let explicit Update visibility override ARM reserved-field policy", async () => {
    await tester
      .expect(
        `${service}
      @patch op update(@body body: { @visibility(Lifecycle.Update) id?: string }): void;
    `,
      )
      .toEmitDiagnostics(immutable("id"));
  });

  it.each(["", "@visibility(Lifecycle.Update)"])(
    "accepts resource properties that allow Update: %s",
    async (annotation) => {
      await tester
        .expect(
          `${service}
          model Resource { ${annotation} value: string; }
          @patch op update(@body body: { value?: string }): Resource;
        `,
        )
        .toBeValid();
    },
  );

  it("reports independent categories without suppressing a finding", async () => {
    await tester
      .expect(
        `${service}
      @parameterVisibility(Lifecycle.Create) @patch
      op update(@body body: { @visibility(Lifecycle.Create) id: string = "fixed" }): { value: string };
    `,
      )
      .toEmitDiagnostics([
        immutable("id"),
        required("id"),
        defaultValue("id"),
        visibility("id"),
        missing("id"),
      ]);
  });

  it("does not trust missing resource lifecycle annotations for reserved fields", async () => {
    await tester
      .expect(
        `${service}
        model Resource { id?: string; name?: string; type?: string; location?: string; }
        @patch op update(@body body: Resource): Resource;
      `,
      )
      .toEmitDiagnostics([
        immutable("id"),
        immutable("name"),
        immutable("type"),
        immutable("location"),
      ]);
  });

  it("does not trust unannotated provisioning state even when its owning rule is suppressed", async () => {
    await tester
      .expect(
        `${service}
        model Properties {
          #suppress "@azure-tools/typespec-azure-resource-manager/arm-resource-provisioning-state" "Legacy model."
          provisioningState?: string;
        }
        model Resource { properties?: Properties; }
        @patch op update(@body body: { properties?: Properties }): Resource;
      `,
      )
      .toEmitDiagnostics(immutable("properties.provisioningState"));
  });

  it("isolates shared models across operation visibility", async () => {
    await tester
      .expect(
        `${service}
      model Patch {
        @visibility(Lifecycle.Create) creator: string;
        @visibility(Lifecycle.Update) value: string;
      }
      @route("/ordinary") @patch op ordinary(@body body: Patch): void;
      @route("/override") @parameterVisibility(Lifecycle.Create) @patch op override(@body body: Patch): void;
    `,
      )
      .toEmitDiagnostics([required("value"), required("creator"), visibility("creator")]);
  });
});

describe("partial-update safety and traversal policies", () => {
  it("checks required fields in root and nested nullable input", async () => {
    await tester
      .expect(
        `${service}
        model Details { /*nested*/value: string; }
        @patch op update(@body body: {
          /*root*/value: string;
          details?: Details | null;
        } | null): void;
      `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("value"), pos: x.pos.root.pos },
        { ...required("details.value"), pos: x.pos.nested.pos },
      ]);
  });
  it("does not exempt identity encoded away from the envelope path", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: {
          @encodedName("application/json", "configuration") identity: { value: string };
        }): void;
      `,
      )
      .toEmitDiagnostics([required("configuration"), required("configuration.value")]);
  });
  it("checks a falsy default", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: { value?: boolean = false }): void;
      `,
      )
      .toEmitDiagnostics(defaultValue("value"));
  });

  it("isolates explicit and implicit optionality on a shared model", async () => {
    await tester
      .expect(
        `${service}
      model Patch { value: string; }
      @route("/explicit") @patch(#{implicitOptionality: false}) op explicit(@body body: Patch): void;
      ${legacyPatch}
      @route("/implicit") @patch(#{implicitOptionality: true}) op implicit(@body body: Patch): void;
    `,
      )
      .toEmitDiagnostics(required("value"));
  });

  it.each(["identity", "IDENTITY"])(
    "exempts top-level encoded %s safety, not shape",
    async (name) => {
      await tester
        .expect(
          `${service}
      @patch op update(@body body: {
        @encodedName("application/json", "${name}") envelope: { required: string; extra?: boolean = false; };
        nested?: { identity: string };
      }): { ${name}: { required: string }; nested: { identity: string }; };
    `,
        )
        .toEmitDiagnostics([missing(`${name}.extra`), required("nested.identity")]);
    },
  );

  it("applies safety outside identity when a model is shared across policies", async () => {
    await tester
      .expect(
        `${service}
      model Shared { value: string; enabled?: boolean = false; }
      @patch op update(@body body: { identity: Shared; other?: Shared }): void;
    `,
      )
      .toEmitDiagnostics([required("other.value"), defaultValue("other.enabled")]);
  });

  it("reports every imported Page occurrence at its local use", async () => {
    await tester
      .expect(
        `${service}
      model Item { value?: string; }
      @patch op update(@body body: {
        /*first*/first?: Azure.Core.Page<Item>;
        /*second*/second?: Azure.Core.Page<Item>;
        identity: Azure.ResourceManager.CommonTypes.ManagedServiceIdentity;
      }): void;
    `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("first.value"), pos: x.pos.first.pos },
        { ...required("second.value"), pos: x.pos.second.pos },
      ]);
  });

  it("terminates recursive layout comparison without skipping later siblings", async () => {
    await tester
      .expect(
        `${service}
      model Node { next?: Node; extra?: string; }
      model Resource { next?: Resource; }
      @patch op update(@body body: { first?: Node; second?: Node }):
        { first: Resource; second: Resource };
    `,
      )
      .toEmitDiagnostics([missing("first.extra"), missing("second.extra")]);
  });

  it("does not expand recursive record values or skip named siblings", async () => {
    await tester
      .expect(
        `${service}
        model Node { value: string; children?: Record<Node>; }
        @patch op update(@body body: { dictionary?: Record<Node>; direct?: Node }): void;
      `,
      )
      .toEmitDiagnostics(required("direct.value"));
  });

  it("checks recursive policy transitions under identity and array elements", async () => {
    await tester
      .expect(
        `${service}
      model Node { value: string; next?: Node; }
      @patch op update(@body body: { identity: Node; nodes?: Node[]; other?: Node }): void;
    `,
      )
      .toEmitDiagnostics(required("other.value"));
  });

  it("permits required array element descendants but checks defaults and shape", async () => {
    await tester
      .expect(
        `${service}
      model Item { id: string; nested: { value: string }; enabled?: boolean = false; extra?: string; }
      @patch op update(@body body: { items?: Item[] }):
        { items: { id: string; nested: { value: string }; enabled: boolean }[] };
    `,
      )
      .toEmitDiagnostics([defaultValue("items[].enabled"), missing("items[].extra")]);
  });

  it("keeps visibility and HTTP item metadata active for array elements", async () => {
    await tester
      .expect(
        `${service}
      model Item { @header header: string; @visibility(Lifecycle.Create) created: string; }
      @parameterVisibility(Lifecycle.Create) @patch
      op update(@bodyRoot body: { items?: Item[] }): { items: { header: string; created: string }[] };
    `,
      )
      .toEmitDiagnostics(visibility("items[].created"));
  });

  it("does not exempt required array properties themselves", async () => {
    await tester
      .expect(
        `${service}
      @patch op update(@body body: { items: { value: string }[] }): void;
    `,
      )
      .toEmitDiagnostics(required("items"));
  });

  it("checks models without expanding excluded collection/union values for safety", async () => {
    await tester
      .expect(
        `${service}
        model Patch {
          scalarValue?: string;
          literalValue?: "ready";
          recordValue?: Record<{ required: string; enabled?: boolean = false }>;
          tupleValue?: [{ required: string; enabled?: boolean = false }];
          unionValue?: { a: string } | { b: string };
          arrayValue?: { id: string }[];
          modelValue?: { /*value*/value: string };
        }
        @patch op update(@body body: Patch): {
          scalarValue: string;
          literalValue: string;
          recordValue: Record<{ required: string; enabled: boolean }>;
          tupleValue: [{ required: string; enabled?: boolean }];
          unionValue: { a: string } | { b: string };
          arrayValue: { id: string }[];
          modelValue: { value: string };
        };
      `,
      )
      .toEmitDiagnostics((x) => ({ ...required("modelValue.value"), pos: x.pos.value.pos }));
  });
});

describe("native discriminators", () => {
  it.each(["", "kind?: string;", "@visibility(Lifecycle.Read) kind: string;"])(
    "does not synthesize or force discriminator properties: %s",
    async (property) => {
      await tester
        .expect(
          `${service}
        @discriminator("kind") model Patch { ${property} value?: string; }
        @patch op update(@body body: Patch): { kind?: string; value?: string; };
      `,
        )
        .toBeValid();
    },
  );
  it("does not synthesize a missing PATCH discriminator for shape comparison", async () => {
    await tester
      .expect(
        `${service}
      @discriminator("kind") model Patch { value?: string; }
      @patch op update(@body body: Patch): { value?: string };
    `,
      )
      .toBeValid();
  });
  it("does not synthesize a missing resource discriminator", async () => {
    await tester
      .expect(
        `${service}
      @discriminator("kind") model Resource { value?: string; }
      @patch op update(@body body: { kind?: string }): Resource;
    `,
      )
      .toEmitDiagnostics(missing("kind"));
  });
  it("checks an inherited required authored discriminator at its declaration", async () => {
    await tester
      .expect(
        `${service}
      @discriminator("kind") model Base { /*kind*/kind: string; }
      model Patch extends Base {}
      model Concrete extends Patch { kind: "concrete"; }
      @patch op update(@body body: Patch): Base;
    `,
      )
      .toEmitDiagnostics((x) => ({ ...required("kind"), pos: x.pos.kind.pos }));
  });
  it("respects implicit optionality for authored discriminators", async () => {
    await tester
      .expect(
        `${service}
      @discriminator("kind") model Patch { kind: string; }
      ${legacyPatch} @patch(#{implicitOptionality: true})
      op update(@body body: Patch): Patch;
    `,
      )
      .toBeValid();
  });
  it("excludes an inherited Read-only discriminator and respects never overrides", async () => {
    await tester
      .expect(
        `${service}
      @discriminator("kind") model Base { @visibility(Lifecycle.Read) kind: string; }
      model Patch extends Base { extra?: never; }
      model Concrete extends Patch { kind: "concrete"; }
      @patch op update(@body body: Patch): { value: string };
    `,
      )
      .toBeValid();
  });
  it("compares the authored inherited encoded object instead of synthetic metadata", async () => {
    await tester
      .expect(
        `${service}
      model Base { @encodedName("application/json", "kind") value?: { extra?: string }; }
      @discriminator("kind") model Patch extends Base {}
      @patch op update(@body body: { details?: Patch }): { details: { kind: string } };
    `,
      )
      .toEmitDiagnostics(incompatibleType("details.kind"));
  });
  it("uses the authored inherited encoded resource discriminator shape", async () => {
    await tester
      .expect(
        `${service}
        model Base { @encodedName("application/json", "kind") value?: { extra?: string }; }
        @discriminator("kind") model Resource extends Base {}
        @patch op update(@body body: { details?: { kind?: { extra?: string } } }):
          { details: Resource };
      `,
      )
      .toBeValid();
  });
});

describe("resource selection", () => {
  it("skips ambiguous shared GET layouts but retains safety", async () => {
    await tester
      .expect(
        `${service}
          model First { value: string; enabled: boolean; }
          model Second { other: string; enabled: boolean; }
          @route("/widgets") @patch op update(@body body: {
            value?: string; /*extra*/extra?: string; /*enabled*/enabled?: boolean = false;
          }): AcceptedResponse;
          @sharedRoute @route("/widgets") @get op first(): First;
          @sharedRoute @route("/widgets") @get op second(): Second;
        `,
      )
      .toEmitDiagnostics((x) => [{ ...defaultValue("enabled"), pos: x.pos.enabled.pos }]);
  });

  it("finds a usable response after a shared GET with no comparison body", async () => {
    await tester
      .expect(
        `${service}
        @route("/widgets") @patch op update(@body body: { extra?: string }): AcceptedResponse;
        @sharedRoute @route("/widgets") @get op empty(): NoContentResponse;
        @sharedRoute @route("/widgets") @get op read(): { value: string };
      `,
      )
      .toEmitDiagnostics(missing("extra"));
  });

  it("prefers GET 200 across shared routes over another GET's 201", async () => {
    await tester
      .expect(
        `${service}
        @route("/widgets") @patch op update(@body body: { extra?: string }): AcceptedResponse;
        @sharedRoute @route("/widgets") @get op created():
          { @statusCode status: 201; @body body: { extra: string } };
        @sharedRoute @route("/widgets") @get op read(): { value: string };
      `,
      )
      .toEmitDiagnostics(missing("extra"));
  });

  it("skips ambiguous equivalent exact status entries", async () => {
    await tester
      .expect(
        `${service}
          model First { value: string; }
          model Second { other: string; }
          model Literal { @statusCode status: 200; @body body: First; }
          model Singleton {
            @minValue(200) @maxValue(200) @statusCode status: int32;
            @body body: Second;
          }
          @patch op update(@body body: { value?: string; /*extra*/extra?: string }):
            Literal | Singleton;
        `,
      )
      .toBeValid();
  });

  it("does not substitute a 201 body for ambiguous PATCH 200 bodies", async () => {
    await tester
      .expect(
        `${service}
        model Json {
          @header contentType: "application/json";
          @body body: { value?: string };
        }
        model Xml {
          @header contentType: "application/xml";
          @body body: { other?: string };
        }
        model Created {
          @statusCode status: 201;
          @body body: { enabled?: boolean };
        }
        @patch op update(@body body: {
          extra?: string;
          /*enabled*/enabled?: boolean = false;
        }): Json | Xml | Created;
      `,
      )
      .toEmitDiagnostics((x) => ({
        ...defaultValue("enabled"),
        pos: x.pos.enabled.pos,
      }));
  });

  it.each([200, 201])("uses PATCH %s", async (status) => {
    await tester
      .expect(
        `${service}
      @route("/widgets") @patch op update(@body body: { extra?: string }):
        { @statusCode status: ${status}; @body body: { value: string }; };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it.each([200, 201])("uses same-path GET %s for asynchronous PATCH", async (status) => {
    await tester
      .expect(
        `${service}
      @route("/widgets") @patch op update(@body body: { extra?: string }): AcceptedResponse;
      @route("/widgets") @get op read():
        { @statusCode status: ${status}; @body body: { value: string }; };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it("prefers PATCH 200 over PATCH 201 and GET", async () => {
    await tester
      .expect(
        `${service}
      @route("/widgets") @patch op update(@body body: { extra?: string }):
        { @statusCode status: 200; @body body: string } |
        { @statusCode status: 201; @body body: { extra: string } };
      @route("/widgets") @get op read(): { extra: string };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it.each(["", '@route("/different") @get op read(): { value: string };'])(
    "skips only shape when no comparison resource exists: %s",
    async (get) => {
      await tester
        .expect(
          `${service}
        @route("/widgets") @patch op update(@body body: { value: string }): AcceptedResponse;
        ${get}
      `,
        )
        .toEmitDiagnostics(required("value"));
    },
  );
  it.each([false, true])("prefers explicit resource association, async: %s", async (async) => {
    await tester
      .expect(
        `${service}
      model Resource { value: string; }
      @TypeSpec.Rest.updatesResource(Resource)
      @route("/widgets") @patch op update(@body body: { extra?: string }):
        ${async ? "AcceptedResponse" : "{ extra: string }"};
      @route("/widgets") @get op read(): { extra: string };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it.each([false, true])("uses status ranges after exact codes (exact: %s)", async (exact) => {
    await tester
      .expect(
        `${service}
      model Range {
        @minValue(200) @maxValue(299) @statusCode status: int32;
        @body body: { ${exact ? "extra" : "value"}: string };
      }
      model Exact { @statusCode status: 200; @body body: { value: string }; }
      @patch op update(@body body: { extra?: string }): Range ${exact ? "| Exact" : ""};
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it("prefers PATCH 201 over same-path GET 200", async () => {
    await tester
      .expect(
        `${service}
      @route("/widgets") @patch op update(@body body: { extra?: string }):
        { @statusCode status: 201; @body body: { value: string } };
      @route("/widgets") @get op read(): { extra: string };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
  it("prefers GET 200 over GET 201", async () => {
    await tester
      .expect(
        `${service}
      @route("/widgets") @patch op update(@body body: { extra?: string }): AcceptedResponse;
      @route("/widgets") @get op read():
        { @statusCode status: 200; @body body: { value: string } } |
        { @statusCode status: 201; @body body: { extra: string } };
    `,
      )
      .toEmitDiagnostics(missing("extra"));
  });
});

describe("scope and applicability", () => {
  it("does not check inherited native File members in a nested derived file", async () => {
    await tester
      .expect(
        `${service}
        model CustomFile extends File {}
        @patch op update(@body body: { attachment?: CustomFile }): void;
      `,
      )
      .toBeValid();
  });

  it("checks each concrete endpoint without also checking its local template instance", async () => {
    await tester
      .expect(
        `${service}
        @patch op Template<T>(@body body: T): void;
        model Patch { /*value*/value: string; }
        @route("/first") op first is Template<Patch>;
        @route("/second") op second is Template<Patch>;
      `,
      )
      .toEmitDiagnostics((x) => [
        { ...required("value"), pos: x.pos.value.pos },
        { ...required("value"), pos: x.pos.value.pos },
      ]);
  });

  it("skips multipart bodies rather than checking their parts as resource properties", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(
          @header contentType: "multipart/form-data",
          @multipartBody body: { required: HttpPart<string> },
        ): void;
      `,
      )
      .toBeValid();
  });

  describe("applicability", () => {
    it("does not borrow a same-path GET from another service", async () => {
      await tester
        .expect(
          `
          @service namespace First {
            @route("/widgets") @patch op update(@body body: { value: string }): AcceptedResponse;
          }
          @service namespace Second { @route("/widgets") @get op read(): { other: string }; }
        `,
        )
        .toEmitDiagnostics(required("value"));
    });

    it("checks PATCH bodies without provider metadata", async () => {
      await tester
        .expect(
          `
          namespace Microsoft.TestService;
          model WidgetPatchBody {
            displayName: string;
            enabled?: boolean = false;
            @visibility(Lifecycle.Create) createdBy?: string;
          }
          @route("/widgets/{name}") @patch
          op update(@path name: string, @body body: WidgetPatchBody): void;
        `,
        )
        .toEmitDiagnostics([required("displayName"), defaultValue("enabled")]);
    });
    it("ignores POST and PUT request bodies", async () => {
      await tester
        .expect(
          `
          namespace Microsoft.TestService;
          model Input { value: string; enabled?: boolean = false; }
          @post op create(@body body: Input): void;
          @put op replace(@body body: Input): void;
        `,
        )
        .toBeValid();
    });
  });
});

describe("type compatibility, body shape, and inherited ARM operations", () => {
  function resourcePatch(properties: string, patch: string, operations = "") {
    return `
      ${service}
      model WidgetProperties { ${properties} }
      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }
      model WidgetPatch { tags?: Record<string>; ${patch} }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
        ${operations}
      }
    `;
  }

  it.each([
    ["string", "int32"],
    ['"first"', '"first" | "second"'],
    ["string[]", "int32[]"],
    ["Record<string>", "Record<int32>"],
    ["Record<{ name?: string }>", "Record<unknown>"],
    ["Record<string[]>", "Record<int32[]>"],
    ["string[]", "(string | null)[]"],
    ["string", "{ nested?: string }"],
  ])("rejects incompatible resource %s and PATCH %s", async (resourceType, patchType) => {
    await tester
      .expect(
        resourcePatch(
          `value?: ${resourceType};`,
          `properties?: { /*target*/value?: ${patchType}; };`,
        ),
      )
      .toEmitDiagnostics(({ pos }) => ({
        ...incompatibleType("properties.value"),
        pos: pos.target.pos,
      }));
  });

  it("reports incompatible properties inside array elements without double-reporting the array", async () => {
    await tester
      .expect(
        resourcePatch(
          `items?: { name?: string }[];`,
          `properties?: { items?: { /*name*/name?: int32 }[]; };`,
        ),
      )
      .toEmitDiagnostics(({ pos }) => ({
        ...incompatibleType("properties.items[].name"),
        pos: pos.name.pos,
      }));
  });

  it.each([
    ["string", "string"],
    ["string", '"first"'],
    ["numeric", "int32"],
    ["string[]", "string[]"],
    ["Record<string>", "Record<string>"],
    ["Record<string>", "Record<string | null>"],
    ["string", "string | null"],
    ["string", "null"],
    ['"first" | "second"', '"first" | "second" | null'],
    ["{ name: string; count: int32 }", "{ name?: string } | null"],
    ["{ name: string; count: int32 }[]", "{ name?: string }[]"],
    ["{ @visibility(Lifecycle.Read) status: string; name: string }[]", "{ name: string }[]"],
    [
      "Record<{ @visibility(Lifecycle.Read) status: string; name: string }>",
      "Record<{ name: string }>",
    ],
  ])("accepts compatible resource %s and PATCH %s", async (resourceType, patchType) => {
    await tester
      .expect(resourcePatch(`value?: ${resourceType};`, `properties?: { value?: ${patchType}; };`))
      .toBeValid();
  });

  it("checks type compatibility inside top-level identity while keeping safety exemptions", async () => {
    await tester
      .expect(
        `${service}
        model UserAssignedIdentity { principalId?: string; }
        model Identity { type: string; userAssignedIdentities?: Record<UserAssignedIdentity>; }
        model Widget is TrackedResource<{}> {
          ...ResourceNameParameter<Widget>;
          identity?: Identity;
        }
        model PatchIdentity {
          type: string;
          /*identities*/userAssignedIdentities?: Record<unknown>;
        }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = { identity?: PatchIdentity }>;
        }
      `,
      )
      .toEmitDiagnostics(({ pos }) => ({
        ...incompatibleType("identity.userAssignedIdentities"),
        pos: pos.identities.pos,
      }));
  });

  it("checks named PATCH keys against resource Record value type", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: { tags?: { /*owner*/owner?: int32 } }): { tags: Record<string> };
      `,
      )
      .toEmitDiagnostics(({ pos }) => ({
        ...incompatibleType("tags.owner"),
        pos: pos.owner.pos,
      }));
  });

  it("does not emit incompatibleType when property is already immutable", async () => {
    await tester
      .expect(
        `${service}
        model Resource { @visibility(Lifecycle.Read) status: string; }
        @patch op update(@body body: { status?: int32 }): Resource;
      `,
      )
      .toEmitDiagnostics(immutable("status"));
  });

  it("retains safety checks inside an object that replaces a resource scalar", async () => {
    await tester
      .expect(
        `${service}
        @patch op update(@body body: {
          /*value*/value?: { /*nested*/nested: string };
        }): { value: string };
      `,
      )
      .toEmitDiagnostics(({ pos }) => [
        { ...incompatibleType("value"), pos: pos.value.pos },
        { ...required("value.nested"), pos: pos.nested.pos },
      ]);
  });

  it.each(["", "[]"])(
    "accepts separately declared resource identifier types (%s)",
    async (collection) => {
      const id = `Azure.Core.armResourceIdentifier<[{ type: "Microsoft.TestService/widgets" }]>${collection}`;
      await tester
        .expect(resourcePatch(`value?: ${id};`, `properties?: { value?: ${id}; };`))
        .toBeValid();
    },
  );

  it("accepts compatible custom scalars sharing a standard scalar base", async () => {
    const id = `Azure.Core.armResourceIdentifier<[{ type: "Microsoft.TestService/widgets" }]>`;
    await tester
      .expect(
        `
        ${service}
        scalar CustomString extends string;
        model WidgetProperties { resourceId?: ${id}; label?: string; }
        model Widget is TrackedResource<WidgetProperties> {
          ...ResourceNameParameter<Widget>;
        }
        model WidgetPatch {
          properties?: { resourceId?: string; label?: CustomString; };
        }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
        }
      `,
      )
      .toBeValid();
  });

  it.each(["string", "int32"])(
    "checks recursive input against each corresponding resource shape (%s)",
    async (nestedType) => {
      const example = tester.expect(
        resourcePatch("node?: ResourceNode;", "properties?: { node?: PatchNode; };") +
          `
          model ResourceNode { name?: string; next?: OtherNode; }
          model OtherNode { name?: ${nestedType}; next?: ResourceNode; }
          model PatchNode { name?: string; next?: PatchNode; }
        `,
      );
      if (nestedType === "string") {
        await example.toBeValid();
      } else {
        await example.toEmitDiagnostics(incompatibleType("properties.node.next.name"));
      }
    },
  );

  it("accepts an explicit null reset of resource tags and does not enforce missingTags", async () => {
    await tester
      .expect(
        `${service}
        model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          @route("/reset") resetTags is ArmCustomPatchSync<Widget, PatchModel = { tags?: null }>;
          @route("/omit") omitTags is ArmCustomPatchSync<Widget, PatchModel = { properties?: { name?: string } }>;
        }
      `,
      )
      .toBeValid();
  });

  it.each(["", "@body body: void"])(
    "requires a request body on associated ARM resource PATCH (%s)",
    async (body) => {
      await tester
        .expect(
          `${service}
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            @armResourceUpdate(Widget) @autoRoute @patch
            update(...ResourceInstanceParameters<Widget>, ${body}): void;
          }
        `,
        )
        .toEmitDiagnostics(missingBody);
    },
  );

  it.each(["string", "string[]", "Record<string>"])(
    "rejects a non-object PATCH body on associated ARM resource PATCH (%s)",
    async (body) => {
      await tester
        .expect(
          `${service}
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            @armResourceUpdate(Widget) @autoRoute @patch
            update(...ResourceInstanceParameters<Widget>, @body body: ${body}): void;
          }
        `,
        )
        .toEmitDiagnostics(nonObjectBody);
    },
  );

  it("rejects a multipart PATCH body on associated ARM resource PATCH", async () => {
    await tester
      .expect(
        `${service}
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          @armResourceUpdate(Widget) @autoRoute @patch
          update(
            ...ResourceInstanceParameters<Widget>,
            @header contentType: "multipart/form-data",
            @multipartBody body: { part: HttpPart<string> },
          ): void;
        }
      `,
      )
      .toEmitDiagnostics(nonObjectBody);
  });

  it.each(["{}", "{ @visibility(Lifecycle.Read) name?: string }"])(
    "rejects an effectively empty PATCH body on associated ARM resource PATCH (%s)",
    async (body) => {
      await tester
        .expect(
          `${service}
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            update is ArmCustomPatchSync<Widget, PatchModel = ${body}>;
          }
        `,
        )
        .toEmitDiagnostics(emptyBody);
    },
  );

  it("does not emit body-shape diagnostics for unassociated non-ARM PATCH operations", async () => {
    await tester
      .expect(
        `${service}
        @route("/missing") @patch op missingBodyOp(): void;
        @route("/empty") @patch op emptyBodyOp(@body body: {}): void;
        @route("/scalar") @patch op scalarBodyOp(@body body: string): void;
      `,
      )
      .toBeValid();
  });

  it("checks operations declared through an ARM interface template", async () => {
    await tester
      .expect(
        `${service}
        model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
        model PatchProperties { extra?: string; }
        @armResourceOperations interface Widgets extends ResourceUpdateAsync<Widget, PatchProperties> {}
      `,
      )
      .toEmitDiagnostics(missing("properties.extra"));
  });

  it("targets the project interface for an empty inherited library PATCH", async () => {
    await tester
      .expect(
        t.code`
        ${service}
        model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface ${t.interface("Widgets")}
          extends ResourceUpdateAsync<Widget, {}> {}
      `,
      )
      .toEmitDiagnostics(({ Widgets }) => {
        const { pos, end } = getSourceLocation(Widgets);
        return { ...emptyBody, pos, end };
      });
  });
});
