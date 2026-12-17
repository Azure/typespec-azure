import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { armNoRecordRule } from "../../src/rules/arm-no-record.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    armNoRecordRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const nsDef = `
@armProviderNamespace
namespace Microsoft.Contoso;
`;

const resource = `
@Azure.ResourceManager.tenantResource
model Widget is ProxyResource<WidgetProperties> {
  @key("widgetName")
  @segment("widgets")
  @path
  @visibility(Lifecycle.Read)
  name: string;
}
`;

it("emits diagnostic when a model property uses Record type", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties {
      props: Record<string>;
    }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic when a model extends Record type", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}  
    model WidgetProperties extends Record<string> {}
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not extend type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic when a model is Record type", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties is Record<string>;
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic when Record is used but not referenced by an ARM resource", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    // should not throw because WidgetProperties is not an ARM resources and is not
    // referenced by an ARM resource.
    model WidgetProperties is Record<string>;
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic when Record is used outside an ARM namespace", async () => {
  await tester
    .expect(
      `
    namespace Test {
      model Props is Record<unknown>;

      @armProviderNamespace
          namespace Arm {
        model WidgetProperties {};
      }
    }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic if an ARM Resource references a model that uses Record type", async () => {
  await tester
    .expect(
      `
    namespace NonArm {
      model Properties is Record<string>;

      @armProviderNamespace
          namespace Arm {
        ${resource}
  
        model WidgetProperties {
          props: Properties;
        }
      }
    }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic if an ARM Resource references a subnamespace model that uses Record type", async () => {
  await tester
    .expect(
      `
    @armProviderNamespace
      namespace Arm {
      ${resource}

      model WidgetProperties {
        props: Sub.Properties;
      }

      namespace Sub {
        model Properties is Record<string>;
      }
    }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("does not emit diagnostic if ArmTagsProperty is used", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties {
      ...Foundations.ArmTagsProperty;
    }
    `,
    )
    .toBeValid();
});

it("emits a diagnostic if a deeply aliased model use Record type", async () => {
  await tester
    .expect(
      `
    ${nsDef}

    model Foo is Bar;
    model Bar is Record<unknown>;

    ${resource}
    model WidgetProperties {
      props: Foo;
    }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    });
});

it("emits diagnostic when a model spreads Record", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties {
      ...Record<string>;
      name?: string;
    }
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
        message:
          "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
      },
    ]);
});

it("emits diagnostic for inline nullable Record union property", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties {
      attrs?: Record<string> | null;
    }
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
        message:
          "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
      },
    ]);
});

it("emits diagnostic for array of Record property", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    model WidgetProperties {
      attrs?: Record<string>[];
    }
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
        message:
          "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
      },
    ]);
});

it("emits one diagnostic for a named union containing Record without duplicating on property use", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    union AttrsUnion {
      map: Record<string>,
      text: string,
    }
    model WidgetProperties {
      attrs?: AttrsUnion;
    }
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
        message:
          "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
      },
    ]);
});

it("does not emit diagnostic for ordinary user-defined models named Record", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    namespace Custom {
      model Record {
        value: string;
      }
    }

    ${resource}
    model WidgetProperties {
      attrs?: Custom.Record;
    }
    `,
    )
    .toBeValid();
});
