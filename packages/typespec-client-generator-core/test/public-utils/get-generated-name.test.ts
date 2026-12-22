import { ok, strictEqual } from "assert";

import type { Model } from "@typespec/compiler";
import { expectDiagnostics, t } from "@typespec/compiler/testing";
import { describe, it } from "vitest";

import { UsageFlags } from "../../src/interfaces.js";
import { getGeneratedName, getHttpOperationWithCache } from "../../src/public-utils.js";
import { getSdkUnion } from "../../src/types.js";
import { createSdkContextForTester, SimpleTester, SimpleTesterWithService } from "../tester.js";

describe("simple anonymous model", () => {
  it("should handle anonymous model used by operation body", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      op test(@body body: {name: string}): void;
    `);
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestRequest");
    strictEqual(models[0].crossLanguageDefinitionId, "TestService.test.Request.anonymous");
    ok(models[0].isGeneratedName);
  });

  it("should handle anonymous model used by operation response", async () => {
    const { program } = await SimpleTesterWithService.compile(`
        op test(): {name: string};
      `);
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestResponse");
    strictEqual(models[0].crossLanguageDefinitionId, "TestService.test.Response.anonymous");
    ok(models[0].isGeneratedName);
  });

  it("should handle anonymous model in both body and response", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      op test(@body body: {name: string}): {name: string};
    `);
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "TestRequest" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.test.Request.anonymous",
      ),
    );
    ok(
      models.find(
        (x) =>
          x.name === "TestResponse" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.test.Response.anonymous",
      ),
    );
  });

  it("should handle anonymous model used by operation response's model", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model A {
        pForA: {
          name: string;
        };
      }
      op test(): A;
    `);
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "APForA" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.anonymous",
      ),
    );
  });

  it("should handle anonymous model used by operation body's model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: {
            name: string;
          };
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "APForA" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.anonymous",
      ),
    );
  });

  it("should handle anonymous model used by both input and output", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: {
            name: string;
          };
        }

        op test(@body body: A): A;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "APForA" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.anonymous",
      ),
    );
  });
});

describe("anonymous model with array or dict", () => {
  it("should handle anonymous model array used by model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          members: {name: string}[];
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "AMember" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.member.anonymous",
      ),
    );
  });

  it("should handle anonymous model array used by operation body", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        op test(@body body: {name: string}[]): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestRequest");
    strictEqual(models[0].crossLanguageDefinitionId, "TestService.test.Request.anonymous");
    ok(models[0].isGeneratedName);
  });

  it("should handle anonymous model dictionary used by operation body", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        op test(@body body: Record<{name: string}>): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestRequest");
    strictEqual(models[0].crossLanguageDefinitionId, "TestService.test.Request.anonymous");
    ok(models[0].isGeneratedName);
  });

  it("should handle anonymous model dictionary used by model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          members: Record<{name: {value: string}}>;
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "AMember" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.member.anonymous",
      ),
    );
    ok(
      models.find(
        (x) =>
          x.name === "AMemberName" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.member.name.anonymous",
      ),
    );
  });
});
describe("anonymous model in base or derived model", () => {
  it("should handle anonymous model used by base model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A extends B {
          name: string;
        }
        model B {
          pForB: {
            name: string;
          };
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "BPForB" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.B.pForB.anonymous",
      ),
    );
  });

  it("should handle anonymous model used by derived model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        @discriminator("kind")
        model Fish {
          age: int32;
        }

        @discriminator("sharktype")
        model Shark extends Fish {
          kind: "shark";
          pForShark: {
            name: string;
          };
        }

        model Salmon extends Fish {
          kind: "salmon";
          pForSalmon: {
            name: string;
          };
        }
        op test(@body body: Fish): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 5);
    ok(
      models.find(
        (x) =>
          x.name === "SharkPForShark" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.Shark.pForShark.anonymous",
      ),
    );
    ok(
      models.find(
        (x) =>
          x.name === "SalmonPForSalmon" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.Salmon.pForSalmon.anonymous",
      ),
    );
  });
});
describe("recursively handle anonymous model", () => {
  it("should handle model A -> model B -> anonymous model case", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: B;
        }

        model B {
          pForB: {
            name: string
          };
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "BPForB" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.B.pForB.anonymous",
      ),
    );
  });

  it("should handle model A -> model B -> model C -> anonymous model case", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: B;
        }

        model B {
          p1ForB: C;
        }

        model C {
          p1ForC: {
            name: string
          };
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 4);
    ok(
      models.find(
        (x) =>
          x.name === "CP1ForC" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.C.p1ForC.anonymous",
      ),
    );
  });

  it("should handle cyclic model reference", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: B;
        }

        model B {
          p1ForB: A;
          p2ForB: {
            name: string;
          };
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "BP2ForB" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.B.p2ForB.anonymous",
      ),
    );
  });

  it("should handle additional properties type", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          ...Record<{name: string}>;
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "AAdditionalProperty" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.AdditionalProperty.anonymous",
      ),
    );
  });

  it("should recursively handle array of anonymous model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: {
            pForAnonymousModel: {
              name: string;
            };
          }[];
        }

        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "APForA" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.anonymous",
      ),
    );
    ok(
      models.find(
        (x) =>
          x.name === "APForAPForAnonymousModel" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.pForAnonymousModel.anonymous",
      ),
    );
  });

  it("should recursively handle dict of anonymous model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: Record<{name: {value: string}}>;
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "APForA" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.anonymous",
      ),
    );
    ok(
      models.find(
        (x) =>
          x.name === "APForAName" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.pForA.name.anonymous",
      ),
    );
  });

  it("model property of union with anonymous model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          b: null | {
              tokens: string[];
          };
        };
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    ok(
      models.find(
        (x) =>
          x.name === "AB1" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.A.b.anonymous",
      ),
    );
  });
});

describe("union model's name", () => {
  it("should handle union model used in model property", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          status: "start" | "stop";
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    const unionEnum = models[0].properties[0].type;
    strictEqual(unionEnum.kind, "enum");
    strictEqual(unionEnum.name, "AStatus");
    ok(unionEnum.isGeneratedName);
    strictEqual(unionEnum.crossLanguageDefinitionId, "TestService.A.status.anonymous");
    strictEqual(models[0].kind, "model");
    const statusProp = models[0].properties[0];
    strictEqual(statusProp.kind, "property");
    strictEqual(statusProp.type.kind, "enum");
    strictEqual(statusProp.type.values.length, 2);
    const startVal = statusProp.type.values.find((x) => x.name === "start");
    ok(startVal);
    strictEqual(startVal.kind, "enumvalue");
    strictEqual(startVal.valueType.kind, "string");

    const stopVal = statusProp.type.values.find((x) => x.name === "stop");
    ok(stopVal);
    strictEqual(stopVal.kind, "enumvalue");
    strictEqual(stopVal.valueType.kind, "string");
  });

  it("should handle union of anonymous model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          items: {name: string} | {test: string} | B;
        }

        model B {
          pForB: string;
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    const diagnostics = context.diagnostics;
    ok(diagnostics);
    strictEqual(models.length, 4);
    const union = models[0].properties[0].type;
    strictEqual(union.kind, "union");
    strictEqual(union.name, "AItems");
    ok(union.isGeneratedName);
    const model1 = union.variantTypes[0];
    strictEqual(model1.kind, "model");
    strictEqual(model1.name, "AItems1");
    ok(model1.isGeneratedName);
    const model2 = union.variantTypes[1];
    strictEqual(model2.kind, "model");
    strictEqual(model2.name, "AItems2");
    ok(model2.isGeneratedName);
    const diagnostic = { code: "@azure-tools/typespec-azure-core/union-enums-invalid-kind" };
    expectDiagnostics(diagnostics, [diagnostic, diagnostic, diagnostic]);
  });

  it("should handle union together with anonymous model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          choices: {status: "start" | "stop"}[];
        }
        op test(@body body: A): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    const test1 = models.find(
      (x) =>
        x.name === "AChoice" &&
        x.isGeneratedName &&
        x.crossLanguageDefinitionId === "TestService.A.choice.anonymous",
    );
    ok(test1);
    strictEqual(test1.properties[0].type.kind, "enum");
    const unionEnum = test1.properties[0].type;
    strictEqual(unionEnum.name, "AChoiceStatus");
    ok(unionEnum.isGeneratedName);
    strictEqual(unionEnum.crossLanguageDefinitionId, "TestService.A.choice.status.anonymous");
  });
});

describe("anonymous model used in multiple operations", () => {
  it("should handle same anonymous model used in different operations", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        model A {
          pForA: B;
        }

        model B {
          pForB: {
            name: string;
          };
        }
        @post
        @route("/op1")
        op op1(@body body: A): void;

        @post
        @route("/op2")
        op op2(@body body: B): void;

        @post
        @route("/op3")
        op op3(@body body: B): boolean;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    ok(
      models.find(
        (x) =>
          x.name === "BPForB" &&
          x.isGeneratedName &&
          x.crossLanguageDefinitionId === "TestService.B.pForB.anonymous",
      ),
    );
  });
});

describe("orphan model with anonymous model", () => {
  it("model", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        @usage(Usage.input | Usage.output)
        model A {
          pForA: {
            name: string;
          };
        }
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 2);
    strictEqual(models[0].properties[0].crossLanguageDefinitionId, "TestService.A.pForA");
    const propType = models[0].properties[0].type;
    strictEqual(propType.kind, "model");
    strictEqual(propType.name, "APForA");
    ok(propType.isGeneratedName);
    // not a defined type in tsp, so no crossLanguageDefinitionId
    strictEqual(propType.crossLanguageDefinitionId, "TestService.A.pForA.anonymous");
    const nameProp = propType.properties[0];
    strictEqual(nameProp.kind, "property");
    strictEqual(nameProp.name, "name");
    strictEqual(nameProp.type.kind, "string");
    strictEqual(nameProp.crossLanguageDefinitionId, "TestService.A.pForA.anonymous.name");
  });

  it("union", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        @usage(Usage.input | Usage.output)
        model A {
          status: "start" | "stop";
        }
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    const unionEnum = models[0].properties[0].type;
    strictEqual(unionEnum.kind, "enum");
    strictEqual(unionEnum.name, "AStatus");
    ok(unionEnum.isGeneratedName);
    // not a defined type in tsp, so no crossLanguageDefinitionId
    strictEqual(unionEnum.crossLanguageDefinitionId, "TestService.A.status.anonymous");
  });

  it("orphan union with null variant should not produce empty generated name", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        union Verbosity {
          "low" | "medium" | "high",
          null,
        }

        union ReasoningEffort {
          "none" | "minimal" | "low" | "medium" | "high",
          null,
        }

        @@usage(ReasoningEffort, Usage.input);
        @@usage(Verbosity, Usage.input);
      `,
    );
    const context = await createSdkContextForTester(program);
    const duplicateDiags =
      context.diagnostics?.filter(
        (d) => d.code === "@azure-tools/typespec-client-generator-core/duplicate-client-name",
      ) ?? [];
    strictEqual(duplicateDiags.length, 0, "Should not have duplicate client name diagnostics");
  });

  it("discriminator model enum name problem", async () => {
    // The root cause of the `EouDetectionModel1` name is the orphan model handling sequence, which cause the constant (will later be replaced by enum value, so not in code model) name collide with the enum name.
    const { program } = await SimpleTester.compile(
      `
        @service
        @versioned(Versions)
        namespace VoiceLive;

        enum Versions {
          v1,
        }

        @discriminator("model")
        @usage(Usage.input)
        model EouDetection {
          \`model\`:
            | "semantic_detection_v1"
            | "semantic_detection_v1_en"
            | "semantic_detection_v1_multilingual"
            | string;
        }

        @usage(Usage.input)
        model AzureSemanticDetection extends EouDetection {
          \`model\`: "semantic_detection_v1";

          @minValue(0)
          timeout_ms?: int32;
        }
      `,
    );
    const context = await createSdkContextForTester(program);
    const eouModel = context.sdkPackage.models.find((m) => m.name === "EouDetection");
    ok(eouModel, "EouDetection model should exist");
    const eouEnum = context.sdkPackage.enums.find((e) => e.name === "EouDetectionModel");
    ok(eouEnum, "Enum should be named 'EouDetectionModel' without numeric suffix");
  });

  it("orphan union anonymous variant should be named from model property context", async () => {
    // Regression test: when @@usage on the union appears before @@usage on the
    // model that references it, the anonymous model variant of the union should
    // still get its generated name from the model property context (e.g.
    // "OuterWithNullableValue"), not from the union context (e.g.
    // "RecursiveNullableType1").
    const { program } = await SimpleTesterWithService.compile(`
      union RecursiveNullableType {
        null,
        {
          inner?: RecursiveNullableType,
        },
      }

      model OuterWithNullable {
        value?: RecursiveNullableType;
      }

      @@access(TestService.RecursiveNullableType, Access.public);
      @@usage(TestService.RecursiveNullableType, Usage.output);
      @@access(TestService.OuterWithNullable, Access.public);
      @@usage(TestService.OuterWithNullable, Usage.output);
    `);
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;

    const outerModel = models.find((m) => m.name === "OuterWithNullable");
    ok(outerModel, "Should find OuterWithNullable model");

    // The anonymous model variant should be named from the model property
    // context, not the union context.
    const anonModel = models.find((m) => m.isGeneratedName);
    ok(anonModel, "Should find the anonymous model variant");
    strictEqual(
      anonModel.name,
      "OuterWithNullableValue",
      "Anonymous model should be named from model property context, not union context",
    );
  });
});

describe("corner case", () => {
  it("anonymous model from spread alias", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        alias RequestParameter = {
          @path
          id: string;
      
          name: string;
        };

        op test(...RequestParameter): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestRequest");
    strictEqual(models[0].usage, UsageFlags.Spread | UsageFlags.Json);
  });

  it("anonymous model for body parameter", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
        op test(foo: string, bar: string): void;
      `,
    );
    const context = await createSdkContextForTester(program);
    const models = context.sdkPackage.models;
    strictEqual(models.length, 1);
    strictEqual(models[0].name, "TestRequest");
    strictEqual(models[0].usage, UsageFlags.Spread | UsageFlags.Json);
  });

  it("anonymous union in response header", async () => {
    const { program, repeatabilityResult } = await SimpleTester.compile(t.code`
      @service
      namespace MyService {
        model ResponseWithAnonymousUnion {
          @header("Repeatability-Result")
          ${t.modelProperty("repeatabilityResult")}: "accepted" | "rejected";

          test: string;
        }

        op test(): ResponseWithAnonymousUnion;
      }
    `);
    const context = await createSdkContextForTester(program);

    strictEqual(repeatabilityResult.type.kind, "Union");
    const unionEnum = getSdkUnion(context, repeatabilityResult.type);
    strictEqual(unionEnum.kind, "enum");
    strictEqual(unionEnum.name, "TestResponseRepeatabilityResult");
    // not a defined type in tsp, so no crossLanguageDefinitionId
    strictEqual(
      unionEnum.crossLanguageDefinitionId,
      "MyService.test.ResponseRepeatabilityResult.anonymous",
    );
    ok(unionEnum.isGeneratedName);
  });

  it("anonymous union in request header", async () => {
    const { program, repeatabilityResult } = await SimpleTester.compile(t.code`
      @service
      namespace MyService {
        model RequestParameterWithAnonymousUnion {
          @header("Repeatability-Result")
          ${t.modelProperty("repeatabilityResult")}: "accepted" | "rejected";

          test: string;
        }

        op test(...RequestParameterWithAnonymousUnion): void;
      }
    `);
    const context = await createSdkContextForTester(program);

    strictEqual(repeatabilityResult.type.kind, "Union");
    const unionEnum = getSdkUnion(context, repeatabilityResult.type);
    strictEqual(unionEnum.kind, "enum");
    strictEqual(unionEnum.name, "TestRequestRepeatabilityResult");
    // not a defined type in tsp, so no crossLanguageDefinitionId
    strictEqual(
      unionEnum.crossLanguageDefinitionId,
      "MyService.test.RequestRepeatabilityResult.anonymous",
    );
    ok(unionEnum.isGeneratedName);
  });

  it("anonymous union with base type", async () => {
    const { program, repeatabilityResult } = await SimpleTester.compile(t.code`
      @service
      namespace MyService {
        model RequestParameterWithAnonymousUnion {
          @header("Repeatability-Result")
          ${t.modelProperty("repeatabilityResult")}: "accepted" | "rejected" | string;

          test: string;
        }

        op test(...RequestParameterWithAnonymousUnion): void;
      }
    `);
    const context = await createSdkContextForTester(program);

    strictEqual(repeatabilityResult.type.kind, "Union");
    const stringType = getSdkUnion(context, repeatabilityResult.type);
    strictEqual(stringType.kind, "enum");
    strictEqual(stringType.values.length, 2);
    strictEqual(stringType.values[0].kind, "enumvalue");
    strictEqual(stringType.values[0].value, "accepted");
    strictEqual(stringType.values[1].kind, "enumvalue");
    strictEqual(stringType.values[1].value, "rejected");
    strictEqual(stringType.valueType.kind, "string");
    strictEqual(stringType.name, "TestRequestRepeatabilityResult");
    strictEqual(stringType.isGeneratedName, true);
    strictEqual(
      stringType.crossLanguageDefinitionId,
      "MyService.test.RequestRepeatabilityResult.anonymous",
    );
  });

  it("anonymous model naming in multi layer sub client", async () => {
    const { program } = await SimpleTester.compile(t.code`
      @service
      namespace MyService {
        namespace Test {
          namespace InnerTest {
            model TestModel {
              anonymousProp: {prop: string}
            }
            op test(): TestModel;
          }
        }
      }
    `);
    const context = await createSdkContextForTester(program);

    // Check the generated name from the SDK package
    const models = context.sdkPackage.models;
    const testModel = models.find((m) => m.name === "TestModel");
    ok(testModel);
    const anonymousPropType = testModel.properties.find((p) => p.name === "anonymousProp")?.type;
    strictEqual(anonymousPropType?.kind, "model");
    strictEqual(anonymousPropType?.name, "TestModelAnonymousProp");
  });

  it("anonymous model in response", async () => {
    const { program, test } = await SimpleTester.compile(t.code`
      @service
      namespace MyService {
        op ${t.op("test")}(): {@header header: string, prop: string};
      }
    `);
    const context = await createSdkContextForTester(program);

    const httpOperation = getHttpOperationWithCache(context, test);
    const name = getGeneratedName(
      context,
      httpOperation.responses[0].responses[0].body?.type as Model,
    );
    strictEqual(name, "TestResponse");
  });

  it("generate name conflict with user defined name", async () => {
    const { program } = await SimpleTesterWithService.compile(`
        model TestResponse {
          prop: string;
        }

        model TestResponse1 {
          prop: string;
        }

        @route("/test")
        op test(): {prop: string};

        @route("/foo")
        op foo(): TestResponse;

        @route("/bar")
        op bar(): TestResponse1;
    `);
    const context = await createSdkContextForTester(program);

    const models = context.sdkPackage.models;
    strictEqual(models.length, 3);
    const TestResponse = models.find((x) => x.name === "TestResponse");
    ok(TestResponse);
    strictEqual(TestResponse.kind, "model");
    strictEqual(TestResponse.isGeneratedName, false);
    strictEqual(TestResponse.crossLanguageDefinitionId, "TestService.TestResponse");
    const TestResponse1 = models.find((x) => x.name === "TestResponse1");
    ok(TestResponse1);
    strictEqual(TestResponse1.kind, "model");
    strictEqual(TestResponse1.isGeneratedName, false);
    strictEqual(TestResponse1.crossLanguageDefinitionId, "TestService.TestResponse1");
    const TestResponse2 = models.find((x) => x.name === "TestResponse2");
    ok(TestResponse2);
    strictEqual(TestResponse2.kind, "model");
    strictEqual(TestResponse2.isGeneratedName, true);
    strictEqual(TestResponse2.crossLanguageDefinitionId, "TestService.test.Response.anonymous");
  });

  it("generated name for body root anonymous model", async function () {
    const { program } = await SimpleTesterWithService.compile(`
      model Test {
        prop: string;
      }
      op test(@bodyRoot body: {@body body: Test}): void;
    `);
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    strictEqual(sdkPackage.models.length, 2);
    const testModel = sdkPackage.models.find((m) => m.name === "Test");
    ok(testModel);
    strictEqual(testModel.properties.length, 1);
    strictEqual(testModel.properties[0].name, "prop");

    const anonymousModel = sdkPackage.models.find((m) => m.name === "TestParameterBody");
    ok(anonymousModel);
    strictEqual(anonymousModel.properties.length, 1);
    strictEqual(anonymousModel.properties[0].kind, "property");
    strictEqual(anonymousModel.properties[0].name, "body");
    strictEqual(anonymousModel.properties[0].type, testModel);
  });
});
