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
    /*target*/model WidgetProperties extends Record<string> {}
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not extend type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("emits diagnostic when a model is Record type", async () => {
  await tester
    .expect(
      `
    ${nsDef}
    ${resource}
    /*target*/model WidgetProperties is Record<string>;
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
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

const recordDiagnostic = {
  code: "@azure-tools/typespec-azure-resource-manager/arm-no-record",
  message:
    "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
};

it.each([
  "Record<string> | null",
  "Record<string>[]",
  "(Record<string> | null)[]",
  "(Record<string>[] | null)[]",
  "{ ...Record<string>; }",
])("reports a dictionary property wrapped as %s", async (type) => {
  await tester
    .expect(`model Properties { /*target*/values: ${type}; }`)
    .toEmitDiagnostics((result) => ({
      ...recordDiagnostic,
      pos: result.pos.target.pos,
    }));
});

it.each(["", "fixed: string;"])("reports a dictionary spread with %s", async (properties) => {
  await tester
    .expect(`/*target*/model Properties { ...Record<string>; ${properties} }`)
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it.each(["extends", "is"])("reports a dictionary spread alongside %s", async (kind) => {
  await tester
    .expect(
      `
      model Base { fixed: string; }
      /*target*/model Properties ${kind} Base { ...Record<string>; }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it.each(["Record<string> | null", "Record<string>[]"])(
  "reports an operation parameter wrapped as %s",
  async (type) => {
    await tester
      .expect(`op test(/*target*/values: ${type}): void;`)
      .toEmitDiagnostics((result) => ({
        ...recordDiagnostic,
        pos: result.pos.target.pos,
      }));
  },
);

it.each(["Record<string> | null", "Record<string>[]"])(
  "reports an operation return type wrapped as %s",
  async (type) => {
    await tester.expect(`/*target*/op test(): ${type};`).toEmitDiagnostics((result) => ({
      ...recordDiagnostic,
      pos: result.pos.target.pos,
    }));
  },
);

it("allows ordinary models named Record", async () => {
  await tester
    .expect(
      `
      namespace Custom { model Record { value: string; } }
      model Properties {
        direct: Custom.Record;
        nullable: Custom.Record | null;
        array: Custom.Record[];
      }
      model Copy is Custom.Record;
      model Derived extends Custom.Record {}
    `,
    )
    .toBeValid();
});

it("allows ordinary object arrays and unions", async () => {
  await tester
    .expect(
      `
      model Value { value: string; }
      model Properties {
        nullable: Value | null;
        array: Value[];
        nested: (Value[] | null)[];
      }
    `,
    )
    .toBeValid();
});

it("reports each named union variant only once when the union is reused", async () => {
  await tester
    .expect(
      `
      union Values {
        /*first*/strings: Record<string>,
        /*second*/numbers: Record<int32>[],
        none: null,
      }
      model Properties { first: Values; second: Values[] | null; }
      op test(values: Values): Values;
    `,
    )
    .toEmitDiagnostics((result) => [
      { ...recordDiagnostic, pos: result.pos.first.pos },
      { ...recordDiagnostic, pos: result.pos.second.pos },
    ]);
});

it("reports independent inline dictionary properties separately", async () => {
  await tester
    .expect(
      `
      model Properties {
        /*first*/first: Record<string> | null;
        /*second*/second: Record<string> | null;
      }
    `,
    )
    .toEmitDiagnostics((result) => [
      { ...recordDiagnostic, pos: result.pos.first.pos },
      { ...recordDiagnostic, pos: result.pos.second.pos },
    ]);
});

it("does not repeat a dictionary spread diagnostic through named models", async () => {
  await tester
    .expect(
      `
      /*target*/model Dictionary { ...Record<string>; }
      model Derived extends Dictionary {}
      model Copy is Dictionary;
      model Spread { ...Dictionary; }
      model Properties { values: Copy[] | null; }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("reports a dictionary inherited through a spread-only generic chain", async () => {
  await tester
    .expect(
      `
      /*target*/model Base<T> extends Record<T> {}
      model Derived<T> extends Base<T> {}
      model Address { ...Derived<string>; }
      model Counts { ...Derived<int32>; }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not extend type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("does not repeat a named dictionary diagnostic through an anonymous spread copy", async () => {
  await tester
    .expect(
      `
      /*target*/model Dictionary { ...Record<string>; }
      model Properties { values: { ...Dictionary; }; }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("preserves library-managed identity properties", async () => {
  await tester
    .expect(
      `
      model Properties {
        identity: CommonTypes.ManagedServiceIdentity;
        ...CommonTypes.ManagedServiceIdentity;
      }
    `,
    )
    .toBeValid();
});

it("reports a concrete operation alias without repeating its template return type", async () => {
  await tester
    .expect(
      `
      op ReadValue<T>(): T;
      /*target*/op read is ReadValue<Record<string>[]>;
    `,
    )
    .toEmitDiagnostics((result) => ({
      ...recordDiagnostic,
      pos: result.pos.target.pos,
    }));
});

it("reports an exposed operation inherited from a template interface", async () => {
  await tester
    .expect(
      `
      interface Reads<T> { /*target*/read(): T; }
      interface Exposed extends Reads<Record<string>[]> {}
    `,
    )
    .toEmitDiagnostics((result) => ({
      ...recordDiagnostic,
      pos: result.pos.target.pos,
    }));
});

it.each(["is Custom.Record<string>;", "{ ...Custom.Record<string>; }"])(
  "reports a generic dictionary reached only through a model source: %s",
  async (source) => {
    await tester
      .expect(
        `
        namespace Custom {
          /*target*/model Record<T> is TypeSpec.Record<T>;
        }
        model Copy ${source}
      `,
      )
      .toEmitDiagnostics((result) => ({
        code: recordDiagnostic.code,
        message:
          "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
        pos: result.pos.target.pos,
      }));
  },
);

it("does not repeat generic dictionary source findings at their uses", async () => {
  await tester
    .expect(
      `
      namespace Custom {
        /*target*/model Dictionary<T> is TypeSpec.Record<T>;
      }
      model Copy is Custom.Dictionary<string>;
      model Properties { values: Custom.Dictionary<string>[] | null; }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("does not repeat copied dictionary inheritance at model-is consumers", async () => {
  await tester
    .expect(
      `
      namespace Custom {
        /*target*/model Record<T> extends TypeSpec.Record<T> {}
      }
      model Copy is Custom.Record<string>;
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not extend type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it.each(["ProxyResource", "TrackedResource"])(
  "reports a resource properties dictionary supplied to %s",
  async (template) => {
    await tester
      .expect(
        `
        ${nsDef}
        /*target*/model Target is ${template}<Record<unknown>> {
          ...ResourceNameParameter<Target>;
        }
      `,
      )
      .toEmitDiagnostics((result) => ({
        ...recordDiagnostic,
        pos: result.pos.target.pos,
      }));
  },
);

it("allows defined resource properties with standard tags and identity", async () => {
  await tester
    .expect(
      `
      ${nsDef}
      model TargetProperties { value: string; }
      model Target is TrackedResource<TargetProperties> {
        ...ResourceNameParameter<Target>;
        identity?: CommonTypes.ManagedServiceIdentity;
      }
    `,
    )
    .toBeValid();
});

it("retains the named owner of a resource properties dictionary", async () => {
  await tester
    .expect(
      `
      ${nsDef}
      /*target*/model TargetProperties is Record<unknown>;
      model Target is ProxyResource<TargetProperties> {
        ...ResourceNameParameter<Target>;
      }
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: recordDiagnostic.code,
      message:
        "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
      pos: result.pos.target.pos,
    }));
});

it("reports independent resources sharing a resource properties dictionary type", async () => {
  await tester
    .expect(
      `
      ${nsDef}
      /*first*/model First is ProxyResource<Record<unknown>> {
        ...ResourceNameParameter<First>;
      }
      /*second*/model Second is ProxyResource<Record<unknown>> {
        ...ResourceNameParameter<Second>;
      }
    `,
    )
    .toEmitDiagnostics((result) => [
      { ...recordDiagnostic, pos: result.pos.first.pos },
      { ...recordDiagnostic, pos: result.pos.second.pos },
    ]);
});

it("does not repeat a resource properties dictionary through a model-is copy", async () => {
  await tester
    .expect(
      `
      ${nsDef}
      /*target*/model Target is ProxyResource<Record<unknown>> {
        ...ResourceNameParameter<Target>;
      }
      model Copy is Target;
    `,
    )
    .toEmitDiagnostics((result) => ({
      ...recordDiagnostic,
      pos: result.pos.target.pos,
    }));
});
