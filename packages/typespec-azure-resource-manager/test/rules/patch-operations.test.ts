import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import { type LinterRuleTester, createLinterRuleTester, t } from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";
import { patchOperationsRule } from "../../src/rules/arm-resource-patch.js";

const code = "@azure-tools/typespec-azure-resource-manager/arm-resource-patch";
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await Tester.createInstance(),
    patchOperationsRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

function resourcePatch(properties: string, patch: string, operations = "") {
  return `
    @service @armProviderNamespace namespace Contoso.Widgets;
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

function missingProperty(name: string) {
  return {
    code,
    message: `The property '${name}' in the PATCH body must be an updatable property of resource 'Widget'.`,
  };
}

it.each(["", "create is ArmResourceCreateOrReplaceSync<Widget>;"])(
  "checks associated PATCH input without depending on a PUT (%s)",
  async (put) => {
    await tester
      .expect(resourcePatch("name?: string;", "properties?: { /*target*/extra?: string; };", put))
      .toEmitDiagnostics(({ pos }) => ({
        ...missingProperty("extra"),
        pos: pos.target.pos,
        end: pos.target.pos + "extra?: string".length,
      }));
  },
);

it("accepts a partial resource update", async () => {
  await tester
    .expect(resourcePatch("name: string; count: int32;", "properties?: { name?: string; };"))
    .toBeValid();
});

it.each([
  ["string", "int32"],
  ['"first"', '"first" | "second"'],
  ["string[]", "int32[]"],
  ["Record<string>", "Record<int32>"],
  ["Record<{ name?: string }>", "Record<unknown>"],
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
      code,
      message: "The type of PATCH property 'value' must be compatible with the resource property.",
      pos: pos.target.pos,
      end: pos.target.pos + `value?: ${patchType}`.length,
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
])("accepts compatible resource %s and PATCH %s", async (resourceType, patchType) => {
  await tester
    .expect(resourcePatch(`value?: ${resourceType};`, `properties?: { value?: ${patchType}; };`))
    .toBeValid();
});

it("does not compare property-level format or value constraints", async () => {
  await tester
    .expect(
      resourcePatch(
        '@maxLength(10) name?: string; @minItems(1) values?: string[]; @format("resource-id") id?: string;',
        "properties?: { name?: string; values?: string[]; id?: string; };",
      ),
    )
    .toBeValid();
});

it.each(["", "[]"])(
  "accepts separately declared resource identifier types (%s)",
  async (collection) => {
    const id = `Azure.Core.armResourceIdentifier<[{ type: "Contoso.Widgets/widgets" }]>${collection}`;
    await tester
      .expect(resourcePatch(`value?: ${id};`, `properties?: { value?: ${id}; };`))
      .toBeValid();
  },
);

it.each([
  ["{ name: string; count: int32 }[]", "{ name?: string }[]"],
  ["{ @visibility(Lifecycle.Read) status: string; name: string }[]", "{ name: string }[]"],
  [
    "Record<{ @visibility(Lifecycle.Read) status: string; name: string }>",
    "Record<{ name: string }>",
  ],
])(
  "does not require whole resource objects inside collections (%s)",
  async (resourceType, patchType) => {
    await tester
      .expect(resourcePatch(`value?: ${resourceType};`, `properties?: { value?: ${patchType}; };`))
      .toBeValid();
  },
);

it.each(["...Patch", "@bodyRoot body: Patch"])(
  "uses effective HTTP body membership (%s)",
  async (body) => {
    await tester
      .expect(
        `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
      model Patch {
        tags?: Record<string>; @header("x-extra") extra?: string;
        properties?: { name?: string };
      }
      @armResourceOperations interface Widgets {
        @armResourceUpdate(Widget) @autoRoute @patch
        update(...ResourceInstanceParameters<Widget>, ${body}): void;
      }
    `,
      )
      .toBeValid();
  },
);

it.each(["string", "Record<string>"])("rejects a non-object PATCH body (%s)", async (body) => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        @armResourceUpdate(Widget) @autoRoute @patch
        update(...ResourceInstanceParameters<Widget>, @body body: ${body}): void;
      }
    `,
    )
    .toEmitDiagnostics({
      code,
      message: "The request body of a PATCH must be a model with a subset of resource properties",
    });
});

it("accepts a nullable single-model PATCH body", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        @armResourceUpdate(Widget) @autoRoute @patch
        update(...ResourceInstanceParameters<Widget>, @body body:
          { tags?: Record<string>; properties?: { name?: string } } | null): void;
      }
    `,
    )
    .toBeValid();
});

it("accepts Update-only resource input absent from a Create-only PUT", async () => {
  await tester
    .expect(
      resourcePatch(
        "@visibility(Lifecycle.Update) value?: string;",
        "properties?: { value?: string; };",
        "@parameterVisibility(Lifecycle.Create) create is ArmResourceCreateOrReplaceSync<Widget>;",
      ),
    )
    .toBeValid();
});

it.each(["Read", "Create"])(
  "rejects PATCH writes to a %s-only resource member",
  async (visibility) => {
    await tester
      .expect(
        resourcePatch(
          `@visibility(Lifecycle.${visibility}) value?: string;`,
          "properties?: { value?: string; };",
        ),
      )
      .toEmitDiagnostics(missingProperty("value"));
  },
);

it("does not accept a leaf behind a Read-only resource ancestor", async () => {
  await tester
    .expect(
      resourcePatch(
        "@visibility(Lifecycle.Read) settings?: { value?: string; };",
        "properties?: { settings?: { value?: string; }; };",
      ),
    )
    .toEmitDiagnostics(missingProperty("settings"));
});

it.each(["Read", "Create"])("ignores %s-only PATCH members", async (visibility) => {
  await tester
    .expect(
      resourcePatch(
        "name?: string;",
        `properties?: { name?: string; @visibility(Lifecycle.${visibility}) extra?: string; };`,
      ),
    )
    .toBeValid();
});

it("matches encoded names and inherited nested properties", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Base { @encodedName("application/json", "value") source?: string; }
      model Properties extends Base {}
      model Widget is TrackedResource<Properties> { ...ResourceNameParameter<Widget>; }
      model PatchBase { @encodedName("application/json", "value") target?: string; }
      model PatchProperties extends PatchBase {}
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget,
          PatchModel = { tags?: Record<string>; properties?: PatchProperties }>;
      }
    `,
    )
    .toBeValid();
});

it("does not match an unrelated same-named nested leaf", async () => {
  await tester
    .expect(
      resourcePatch(
        "first?: { value?: string; }; second?: {};",
        "properties?: { second?: { value?: string; }; };",
      ),
    )
    .toEmitDiagnostics(missingProperty("value"));
});

it("respects inherited members overridden with never", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Base { value?: string; }
      model Properties extends Base { value?: never; }
      model Widget is TrackedResource<Properties> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget,
          PatchModel = { tags?: Record<string>; properties?: { value?: string } }>;
      }
    `,
    )
    .toEmitDiagnostics(missingProperty("value"));
});

it("terminates recursive input without hiding distinct sibling declarations", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model ResourceNode { name?: string; next?: ResourceNode; }
      model FirstPatch { name?: string; extra?: string; next?: FirstPatch; }
      model SecondPatch { name?: string; extra?: string; next?: SecondPatch; }
      model Widget is TrackedResource<{ first?: ResourceNode; second?: ResourceNode }> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          tags?: Record<string>; properties?: { first?: FirstPatch; second?: SecondPatch }
        }>;
      }
    `,
    )
    .toEmitDiagnostics([missingProperty("extra"), missingProperty("extra")]);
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
      await example.toEmitDiagnostics({
        code,
        message: "The type of PATCH property 'name' must be compatible with the resource property.",
      });
    }
  },
);

it("reports a shared invalid declaration once across resource operations", async () => {
  await tester
    .expect(
      resourcePatch(
        "name?: string;",
        "properties?: { extra?: string; };",
        '@route("/other") second is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;',
      ),
    )
    .toEmitDiagnostics(missingProperty("extra"));
});

it("accepts an object container without Update-visible children", async () => {
  await tester
    .expect(
      resourcePatch(
        "settings?: { @visibility(Lifecycle.Create, Lifecycle.Read) value?: string; };",
        "properties?: { settings?: {}; };",
      ),
    )
    .toBeValid();
});

it.each(["", "@body body: void"])("requires an associated PATCH body (%s)", async (body) => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        @armResourceUpdate(Widget) @autoRoute @patch
        update(...ResourceInstanceParameters<Widget>, ${body}): void;
      }
    `,
    )
    .toEmitDiagnostics({ code, message: "The PATCH operation must have a request body." });
});

it.each(["{}", "{ @visibility(Lifecycle.Read) name?: string }"])(
  "rejects an effectively empty PATCH model %s",
  async (body) => {
    await tester
      .expect(
        `
        @service @armProviderNamespace namespace Contoso.Widgets;
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          update is ArmCustomPatchSync<Widget, PatchModel = ${body}>;
        }
      `,
      )
      .toEmitDiagnostics({
        code,
        message: "The PATCH request body must contain at least one updatable property.",
      });
  },
);

it("retains the tags requirement", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = { properties?: { name?: string } }>;
      }
    `,
    )
    .toEmitDiagnostics({ code, message: "Resource PATCH must contain the 'tags' property." });
});

it("accepts an explicit reset of resource tags", async () => {
  await tester
    .expect(resourcePatch("", "").replace("tags?: Record<string>", "tags?: null"))
    .toBeValid();
});

it("does not check unassociated custom HTTP operations", async () => {
  await tester
    .expect(
      `
      @service namespace Test;
      @route("/widgets") @put op create(@body body: { name?: string }): void;
      @route("/widgets") @patch op update(@body body: { extra?: string }): void;
    `,
    )
    .toBeValid();
});

it("checks operations declared through an ARM interface template", async () => {
  await tester
    .expect(
      `
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is TrackedResource<{ name?: string }> { ...ResourceNameParameter<Widget>; }
      model PatchProperties { extra?: string; }
      @armResourceOperations interface Widgets extends ResourceUpdateAsync<Widget, PatchProperties> {}
    `,
    )
    .toEmitDiagnostics(missingProperty("extra"));
});

it("targets the project interface for an empty inherited library PATCH", async () => {
  await tester
    .expect(
      t.code`
      @service @armProviderNamespace namespace Contoso.Widgets;
      model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface ${t.interface("Widgets")}
        extends ResourceUpdateAsync<Widget, {}> {}
    `,
    )
    .toEmitDiagnostics(({ Widgets }) => {
      const { pos, end } = getSourceLocation(Widgets);
      return {
        code,
        message: "The PATCH request body must contain at least one updatable property.",
        pos,
        end,
      };
    });
});
