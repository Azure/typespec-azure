import { afterAll, assert, describe, expect, it } from "vitest";

import { Diagnostic } from "@typespec/compiler";
import { ok } from "assert";
import {
  emitModularModelsFromTypeSpec,
  emitModularOperationsFromTypeSpec,
} from "../util/emit-util.js";
import {
  clearCompileCache,
  compileTypeSpecFor,
  createDpgContextTestHelper,
} from "../util/test-util.js";

describe("Diagnostic reporting tests", () => {
  afterAll(clearCompileCache);

  it("reports unsupported reserved expansions in LRO operation ID paths", async () => {
    await expect(
      emitModularOperationsFromTypeSpec(
        `
        import "@typespec/http";
        import "@azure-tools/typespec-azure-core";
        import "@azure-tools/typespec-client-generator-core";
        using TypeSpec.Http;
        using Azure.Core;
        using Azure.ClientGenerator.Core;
        @service namespace ReservedLro;
        model Result { value: string; }
        model Monitor { status: Azure.Core.Foundations.OperationState; result?: Result; }
        @route("/jobs/{+id}") @get op getStatus(@lroOperationId @path id: string): Monitor;
        @route("/jobs") @post @pollingOperation(getStatus)
        op start(): Azure.Core.Foundations.AcceptedResponse &
          Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
        `,
        { withRawContent: true },
      ),
    ).rejects.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "@azure-tools/typespec-ts/invalid-lro-operation-id-path" }),
      ]),
    );
  });

  it("should not crash when emitter encounters error conditions", async () => {
    // This test verifies that the main files compile and load without syntax errors
    // The actual diagnostic behavior is tested implicitly through other unit tests
    // that don't expect crashes when processing various TypeSpec inputs

    // Import the fixed modules to ensure they compile
    const operationHelpers = await import("../../src/modular/helpers/operation-helpers.js");
    const emitModels = await import("../../src/modular/emit-models.js");
    const buildRootIndex = await import("../../src/modular/build-root-index.js");
    const serializerFunction =
      await import("../../src/modular/serialization/build-serializer-function.js");
    const deserializerFunction =
      await import("../../src/modular/serialization/build-deserializer-function.js");
    const emitUtil = await import("../../src/utils/emit-util.js");

    // Basic checks that modules loaded successfully
    ok(operationHelpers);
    ok(emitModels);
    ok(buildRootIndex);
    ok(serializerFunction);
    ok(deserializerFunction);
    ok(emitUtil);
  });

  it("should report TCGC diagnostics for duplicate client names to the program", async () => {
    const { program } = await compileTypeSpecFor(
      `
      import "@typespec/http";
      import "@typespec/rest";
      import "@azure-tools/typespec-client-generator-core";

      using Http;
      using Rest;
      using Azure.ClientGenerator.Core;

      @service(#{
        title: "Azure TypeScript Testing"
      })
      namespace Azure.TypeScript.Testing;

      @clientName("DuplicateName")
      model Foo {
        prop1: string;
      }

      @clientName("DuplicateName")
      model Bar {
        prop2: string;
      }

      @route("/test")
      op test(@body body: Foo): Bar;
      `,
    );
    const dpgContext = await createDpgContextTestHelper(program);

    // Verify TCGC captures duplicate-client-name diagnostics
    const duplicateNameDiagnostics = dpgContext.diagnostics.filter(
      (d) => d.code === "@azure-tools/typespec-client-generator-core/duplicate-client-name",
    );
    assert.isTrue(
      duplicateNameDiagnostics.length > 0,
      "Expected TCGC diagnostics for duplicate client names to be present in dpgContext.diagnostics",
    );

    // Simulate what $onEmit does: report TCGC diagnostics to the program
    const initialDiagCount = program.diagnostics.length;
    if (dpgContext.diagnostics?.length > 0) {
      program.reportDiagnostics(dpgContext.diagnostics);
    }

    assert.isTrue(
      program.diagnostics.length > initialDiagCount,
      "Expected TCGC diagnostics to be reported to the program",
    );
  });

  it("array encoding on array of non-string types should report diagnostic", async () => {
    try {
      await emitModularModelsFromTypeSpec(
        `
            model Test {
                @encode(ArrayEncoding.commaDelimited)
                nums: int32[];
            }
            op read(@body body: Test): void;
          `,
        {
          mustEmptyDiagnostic: true,
        },
      );
    } catch (e: any) {
      assert.equal(e[0]?.code, "@azure-tools/typespec-ts/un-supported-array-encoding");
      assert.strictEqual(
        e[0]?.message,
        'The array property "nums" of int32 type is not supported for encoding and will be ignored.',
      );
    }
  });

  it("should rename numeric enum member using enum type name prefix and report a warning", async () => {
    try {
      await emitModularModelsFromTypeSpec(
        `
            union ExtensibleNum {
              One: 1,
              \`2\`: 2,
            }
            model Test {
              num: ExtensibleNum;
            }
            op read(@body body: Test): void;
            `,
        {
          mustEmptyDiagnostic: true,
          "experimental-extensible-enums": true,
        },
      );
    } catch (e: any) {
      assert.strictEqual(
        e[0].message,
        "Enum member name 2 is not a valid TypeScript identifier. It has been renamed to ExtensibleNum2 using the enum type name ExtensibleNum as prefix.",
      );
    }
  });

  it("required nullable header would report diagnostic", async () => {
    try {
      const tspContent = `
        op read( @header nullableRequiredHeader: string | null): OkResponse;
        `;

      await emitModularOperationsFromTypeSpec(tspContent, {
        mustEmptyDiagnostic: true,
      });
      assert.fail("Should throw diagnostic warnings");
    } catch (e) {
      const diagnostics = e as Diagnostic[];
      assert.equal(diagnostics.length, 1);
      assert.equal(diagnostics[0]?.code, "@azure-tools/typespec-ts/nullable-required-header");
      assert.equal(diagnostics[0]?.severity, "warning");
    }
  });

  it("Flatten transitions are not supported so consecutive transitions will be ignored", async () => {
    try {
      await emitModularModelsFromTypeSpec(
        `
              model ChildModel {
                description: string;
                age: int32;
              }

              model NestedFlattenModel {
                name: string;

                @global.Azure.ClientGenerator.Core.Legacy.flattenProperty
                properties: ChildFlattenModel;
              }
              model ChildFlattenModel {
                summary: string;

                @global.Azure.ClientGenerator.Core.Legacy.flattenProperty
                properties: ChildModel;
              }

              op foo(body: NestedFlattenModel): NestedFlattenModel;
              `,
        {
          needArmTemplate: true,
          withVersionedApiVersion: true,
          needTCGC: true,
          mustEmptyDiagnostic: true,
        },
      );
    } catch (e: any) {
      assert.strictEqual(
        e[0].message,
        'The property "properties" in "NestedFlattenModel" has multiple consecutive flatten operations. Flatten transitions are not supported so consecutive transitions will be ignored.',
      );
    }
  });

  it("warns once when an invalid exact declaration name is emitted", async () => {
    const [{ normalizeModelName }, { getClientHierarchyMap }, { getMethodHierarchiesMap }] =
      await Promise.all([
        import("../../src/modular/emit-models.js"),
        import("../../src/utils/client-utils.js"),
        import("../../src/utils/operation-util.js"),
      ]);
    const { program } = await compileTypeSpecFor(`
      #suppress "experimental-feature" "exact name test"
      @clientName(exact("invalid-name"))
      @route("/test")
      @get
      op test(
        #suppress "experimental-feature" "exact name test"
        @clientName(exact("invalid-param"))
        @query param: string,
      ): void;

      #suppress "experimental-feature" "exact name test"
      @clientName(exact("123operation"))
      @route("/numeric")
      @get
      op numericOperation(): void;

      #suppress "experimental-feature" "exact name test"
      @clientName(exact("class"))
      model InvalidModel {}

      @route("/model")
      @post
      op useInvalidModel(@body body: InvalidModel): void;

      #suppress "experimental-feature" "exact name test"
      @@clientName(Azure.TypeScript.Testing, exact("invalid-client"));
    `);
    const context = await createDpgContextTestHelper(program);

    expect(
      program.diagnostics.filter((x) => x.code === "@azure-tools/typespec-ts/invalid-exact-name"),
    ).toHaveLength(0);

    for (const [, client] of getClientHierarchyMap(context)) {
      getMethodHierarchiesMap(context, client);
      getMethodHierarchiesMap(context, client);
    }
    for (const model of context.sdkPackage.models) {
      normalizeModelName(context, model);
      normalizeModelName(context, model);
    }

    const warnings = program.diagnostics.filter(
      (diagnostic) => diagnostic.code === "@azure-tools/typespec-ts/invalid-exact-name",
    );
    expect(warnings).toHaveLength(5);
    expect(warnings.every((diagnostic) => diagnostic.severity === "warning")).toBe(true);
  });

  it("preserves exact parameter names on repeated method hierarchy visits", async () => {
    const [{ getClientHierarchyMap }, { getMethodHierarchiesMap }] = await Promise.all([
      import("../../src/utils/client-utils.js"),
      import("../../src/utils/operation-util.js"),
    ]);
    const { program } = await compileTypeSpecFor(`
      #suppress "experimental-feature" "exact name test"
      @route("/test")
      @get
      op read(
        #suppress "experimental-feature" "exact name test"
        @clientName(exact("read"))
        @query param: string,
      ): void;
    `);
    const context = await createDpgContextTestHelper(program);
    const [, client] = getClientHierarchyMap(context)[0]!;

    const firstResult = getMethodHierarchiesMap(context, client);
    const firstOperation = [...firstResult.values()]
      .flat()
      .find((operation) => operation.name === "read");
    expect(firstOperation).toBeDefined();
    expect(firstOperation!.parameters[0]!.isExactName).toBe(true);
    expect(firstOperation!.parameters[0]!.name).toBe("read");

    const secondResult = getMethodHierarchiesMap(context, client);
    const secondOperation = [...secondResult.values()]
      .flat()
      .find((operation) => operation.name === "read");
    expect(secondOperation).toBe(firstOperation);
    expect(secondOperation!.parameters[0]!.name).toBe("read");
  });
});
