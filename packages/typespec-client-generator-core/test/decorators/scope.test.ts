import { deepStrictEqual, ok, strictEqual } from "assert";

import { setTypeSpecNamespace } from "@typespec/compiler";
import { expectDiagnostics, mockFile, t } from "@typespec/compiler/testing";
import { describe, it } from "vitest";

import { getAccess, getClientNameOverride, getClientOptionValue } from "../../src/decorators.js";
import { getSdkModel } from "../../src/types.js";
import { createSdkContextForTester, SimpleTester, SimpleTesterWithService } from "../tester.js";

describe("Azure.ClientGenerator.Core.DecoratorOptions", () => {
  it("accepts the legacy plain-string scope argument", async () => {
    const { program, func } = await SimpleTester.compile(t.code`
      @clientName("RenamedFunc", "csharp")
      op ${t.op("func")}(): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    strictEqual(getClientNameOverride(context, func), "RenamedFunc");

    const pythonContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    strictEqual(getClientNameOverride(pythonContext, func), undefined);
  });

  it("scoped decorators still apply to all emitters by default", async () => {
    const { program, func } = await SimpleTester.compile(t.code`
      @access(Access.internal, "!csharp")
      op ${t.op("func")}(): void;
    `);

    const contextCsharp = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    strictEqual(getAccess(contextCsharp, func), "public");

    const contextPython = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    strictEqual(getAccess(contextPython, func), "internal");
  });

  it("accepts a typed DecoratorOptions bag in place of the legacy plain-string scope", async () => {
    const { program, func } = await SimpleTester.compile(t.code`
      @clientName("RenamedFunc", #{ scope: "csharp" })
      op ${t.op("func")}(): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    strictEqual(getClientNameOverride(context, func), "RenamedFunc");

    const pythonContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    strictEqual(getClientNameOverride(pythonContext, func), undefined);
  });

  it("treats the legacy string scope and the equivalent DecoratorOptions bag as equivalent", async () => {
    const { program, legacyFunc, optionsFunc } = await SimpleTester.compile(t.code`
      @route("/legacy")
      @access(Access.internal, "!(csharp, java)")
      op ${t.op("legacyFunc")}(): void;

      @route("/options")
      @access(Access.internal, #{ scope: "!(csharp, java)" })
      op ${t.op("optionsFunc")}(): void;
    `);

    for (const emitterName of ["@azure-tools/typespec-csharp", "@azure-tools/typespec-python"]) {
      const context = await createSdkContextForTester(program, { emitterName });
      strictEqual(getAccess(context, legacyFunc), getAccess(context, optionsFunc));
    }
  });

  it("supports grouped and negated scopes through the DecoratorOptions bag", async () => {
    const { program, func } = await SimpleTester.compile(t.code`
      @access(Access.internal, #{ scope: "!(csharp, java)" })
      op ${t.op("func")}(): void;
    `);

    const contextCsharp = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    strictEqual(getAccess(contextCsharp, func), "public");

    const contextPython = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    strictEqual(getAccess(contextPython, func), "internal");
  });

  it("treats the legacy string scope and the equivalent DecoratorOptions bag as equivalent for @usage", async () => {
    const { program, LegacyModel, OptionsModel } = await SimpleTester.compile(t.code`
      @usage(Usage.input, "csharp,python")
      model ${t.model("LegacyModel")} {}

      @usage(Usage.input, #{ scope: "csharp,python" })
      model ${t.model("OptionsModel")} {}
    `);

    for (const emitterName of [
      "@azure-tools/typespec-csharp",
      "@azure-tools/typespec-python",
      "@azure-tools/typespec-java",
    ]) {
      const context = await createSdkContextForTester(program, { emitterName });
      const sdkModelLegacy = getSdkModel(context, LegacyModel);
      const sdkModelOptions = getSdkModel(context, OptionsModel);
      strictEqual(sdkModelLegacy.usage, sdkModelOptions.usage);
    }
  });

  it("supports comma-separated positive scopes through the DecoratorOptions bag for multiple decorators on the same target", async () => {
    const { program, func } = await SimpleTester.compile(t.code`
      @clientName("RenamedFunc", #{ scope: "csharp,python" })
      @access(Access.internal, #{ scope: "csharp,python" })
      op ${t.op("func")}(): void;
    `);

    for (const emitterName of ["@azure-tools/typespec-csharp", "@azure-tools/typespec-python"]) {
      const context = await createSdkContextForTester(program, { emitterName });
      strictEqual(getClientNameOverride(context, func), "RenamedFunc");
      strictEqual(getAccess(context, func), "internal");
    }

    const javaContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-java",
    });
    strictEqual(getClientNameOverride(javaContext, func), undefined);
    strictEqual(getAccess(javaContext, func), "public");
  });
});

describe("@clientOption scope requirement", () => {
  it("reports decorator-requires-scope for an empty DecoratorOptions bag", async () => {
    const [{ program, UseOption }, diagnostics] = await SimpleTester.compileAndDiagnose(t.code`
      @clientOption("x", "y", #{})
      model ${t.model("UseOption")} {}
    `);

    expectDiagnostics(diagnostics, [
      {
        code: "@azure-tools/typespec-client-generator-core/client-option",
        severity: "warning",
      },
      {
        code: "@azure-tools/typespec-client-generator-core/decorator-requires-scope",
        severity: "warning",
      },
    ]);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    strictEqual(getClientOptionValue(context, UseOption, "x"), undefined);
  });

  it("materializes an SDK package when a referenced model carries a DecoratorOptions bag scope", async () => {
    // Regression: the options-bag scope on @clientOption must be normalized to its plain-string
    // form before decorator arguments are materialized. Otherwise the model is run through
    // getDecoratorArgValue and later handed to the string-only isScopeApplicable, crashing with
    // "scope.match is not a function" once the model is referenced by an operation.
    const { program } = await SimpleTesterWithService.compile(`
      #suppress "@azure-tools/typespec-client-generator-core/client-option" "test"
      @clientOption("flag", true, #{ scope: "python" })
      model Payload {
        id: string;
      }

      op get(): Payload;
    `);

    const pythonContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    ok(pythonContext.sdkPackage.models.find((x) => x.name === "Payload"));

    const csharpContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    ok(csharpContext.sdkPackage.models.find((x) => x.name === "Payload"));
  });

  it("preserves a custom decorator's type-level string scope argument", async () => {
    // Regression: the `scope` argument special-casing must only fire for the marshalled forms of
    // the built-in scope argument (a legacy plain string or a `DecoratorOptions` bag). A custom,
    // allowlisted decorator that declares a *type-level* `scope: string` parameter surfaces its
    // argument here as a compiler string-literal type. That must flow through the normal
    // `getDecoratorArgValue` conversion so its value ("python") is preserved. If it were forced
    // through `normalizeScope` instead it would become `scope: undefined`, which both loses the
    // value and defeats emitter-scope filtering (the decorator would then be emitted for every
    // emitter rather than just the matching one).
    function $scopedMarker(): void {}
    setTypeSpecNamespace("Custom", $scopedMarker);

    const { program } = await SimpleTester.files({
      "scoped-marker.js": mockFile.js({ $scopedMarker }),
    }).import("./scoped-marker.js").compile(`
        namespace Custom {
          extern dec scopedMarker(target: unknown, scope: string);
        }

        @service(#{ title: "Test Service" })
        namespace TestService {
          @Custom.scopedMarker("python")
          model Widget {
            id: string;
          }

          op get(): Widget;
        }
      `);

    const allowList = ["Custom\\.@scopedMarker"];

    const pythonContext = await createSdkContextForTester(
      program,
      { emitterName: "@azure-tools/typespec-python" },
      { additionalDecorators: allowList },
    );
    const pythonWidget = pythonContext.sdkPackage.models.find((x) => x.name === "Widget");
    ok(pythonWidget);
    deepStrictEqual(pythonWidget.decorators, [
      { name: "Custom.@scopedMarker", arguments: { scope: "python" } },
    ]);

    const csharpContext = await createSdkContextForTester(
      program,
      { emitterName: "@azure-tools/typespec-csharp" },
      { additionalDecorators: allowList },
    );
    const csharpWidget = csharpContext.sdkPackage.models.find((x) => x.name === "Widget");
    ok(csharpWidget);
    // `scope: "python"` does not apply to the C# emitter, so the decorator is filtered out.
    deepStrictEqual(csharpWidget.decorators, []);
  });

  it("preserves the full options bag on a custom decorator's marshalled scope argument", async () => {
    // Regression: when a custom, allowlisted decorator declares a `valueof` options bag as its
    // `scope` argument, the marshalled value must be exposed in full instead of being collapsed to
    // just the scope string. This proves additional (future) `DecoratorOptions`-style fields are not
    // dropped, while the scope string is still used to filter by emitter.
    function $scopedMarker(): void {}
    setTypeSpecNamespace("Custom", $scopedMarker);

    const { program } = await SimpleTester.files({
      "scoped-marker.js": mockFile.js({ $scopedMarker }),
    }).import("./scoped-marker.js").compile(`
        namespace Custom {
          model MarkerScope {
            scope: string;
            label: string;
          }
          extern dec scopedMarker(target: unknown, scope: valueof MarkerScope);
        }

        @service(#{ title: "Test Service" })
        namespace TestService {
          @Custom.scopedMarker(#{ scope: "python", label: "hello" })
          model Widget {
            id: string;
          }

          op get(): Widget;
        }
      `);

    const allowList = ["Custom\\.@scopedMarker"];

    const pythonContext = await createSdkContextForTester(
      program,
      { emitterName: "@azure-tools/typespec-python" },
      { additionalDecorators: allowList },
    );
    const pythonWidget = pythonContext.sdkPackage.models.find((x) => x.name === "Widget");
    ok(pythonWidget);
    // The whole bag is preserved (including `label`), not collapsed to `scope: "python"`.
    deepStrictEqual(pythonWidget.decorators, [
      { name: "Custom.@scopedMarker", arguments: { scope: { scope: "python", label: "hello" } } },
    ]);

    const csharpContext = await createSdkContextForTester(
      program,
      { emitterName: "@azure-tools/typespec-csharp" },
      { additionalDecorators: allowList },
    );
    const csharpWidget = csharpContext.sdkPackage.models.find((x) => x.name === "Widget");
    ok(csharpWidget);
    // `scope: "python"` still filters the decorator out for the C# emitter.
    deepStrictEqual(csharpWidget.decorators, []);
  });
});

it("emitter with same scope as decorator", async () => {
  const { program, func } = await SimpleTester.compile(t.code`
    @access(Access.internal, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  const actual = getAccess(context, func);
  strictEqual(actual, "internal");
});

it("emitter different scope from decorator", async () => {
  const code = t.code`
    @access(Access.internal, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;
  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "public");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "internal");
});

it("emitter first in decorator scope list", async () => {
  const { program, func } = await SimpleTester.compile(t.code`
    @access(Access.internal, "java")
    @access(Access.internal, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-java",
  });
  const actual = getAccess(context, func);
  strictEqual(actual, "internal");
});

it("emitter second in decorator scope list", async () => {
  const { program, func } = await SimpleTester.compile(t.code`
    @access(Access.internal, "java")
    @access(Access.internal, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  const actual = getAccess(context, func);
  strictEqual(actual, "internal");
});

it("emitter excluded from decorator scope list", async () => {
  const code = t.code`
    @access(Access.internal, "java")
    @access(Access.internal, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;
  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);

  strictEqual(getAccess(context, func), "public");
  const { program: programJava, func: funcJava } = await SimpleTester.compile(code);
  const contextJava = await createSdkContextForTester(programJava, {
    emitterName: "@azure-tools/typespec-java",
  });
  strictEqual(getAccess(contextJava, funcJava), "internal");
});

it("no scope decorator", async () => {
  const { program } = await SimpleTester.compile(`
      @service
      namespace MyService {
        model Test {
          prop: string;
        }
        op func(
          @body body: Test
        ): void;
      }
    `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients.find((x) => x.methods.find((m) => m.name === "func"));
  const model = sdkPackage.models.find((x) => x.name === "Test");
  ok(client);
  ok(model);
});

it("first non-scoped decorator then scoped decorator", async () => {
  const code = t.code`
    @access(Access.public, "csharp")
    @access(Access.internal)
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "internal");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "public");
});

it("first scoped decorator then non-scoped decorator", async () => {
  const code = t.code`
    @access(Access.internal)
    @access(Access.public, "csharp")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "internal");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "public");
});

it("first non-scoped augmented decorator then scoped augmented decorator", async () => {
  const code = t.code`
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;

    @@access(func, Access.public);
    @@access(func, Access.internal, "csharp"); 
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "public");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "internal");
});

it("first scoped augmented decorator then non-scoped augmented decorator", async () => {
  const code = t.code`
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;

    @@access(func, Access.internal, "csharp");
    @@access(func, Access.public);
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "public");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "internal");
});

it("two scoped decorators", async () => {
  const code = t.code`
    @access(Access.internal, "csharp")
    @access(Access.internal, "python")
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "internal");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "internal");
});

it("two non-scoped decorators", async () => {
  const code = t.code`
    @access(Access.internal)
    @access(Access.public)
    op ${t.op("func")}(
      @query("createdAt")
      createdAt: utcDateTime;
    ): void;
  `;

  const { program, func } = await SimpleTester.compile(code);
  const context = await createSdkContextForTester(program);
  strictEqual(getAccess(context, func), "internal");

  const { program: programCsharp, func: funcCsharp } = await SimpleTester.compile(code);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, funcCsharp), "internal");
});

it("csv scope list", async () => {
  function getCodeTemplate(language: string) {
    return t.code`
      @access(Access.internal, "${language}")
      model ${t.model("Test")} {
        prop: string;
      }
      `;
  }

  const testCode = getCodeTemplate("python,csharp");
  const { program: programPython, Test: TestPython } = await SimpleTester.compile(testCode);
  const contextPython = await createSdkContextForTester(programPython, {
    emitterName: "@azure-tools/typespec-python",
  });
  strictEqual(getAccess(contextPython, TestPython), "internal");

  const { program: programCsharp, Test: TestCSharp } = await SimpleTester.compile(testCode);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, TestCSharp), "internal");

  const { program: programJava, Test: TestJava } = await SimpleTester.compile(testCode);
  const contextJava = await createSdkContextForTester(programJava, {
    emitterName: "@azure-tools/typespec-java",
  });
  strictEqual(getAccess(contextJava, TestJava), "public");
});

it("csv scope list augment", async () => {
  function getCodeTemplate(language: string) {
    return t.code`
      model ${t.model("Test")} {
        prop: string;
      }

      @@access(Test, Access.public, "java, ts");
      @@access(Test, Access.internal, "${language}");
      `;
  }

  const testCode = getCodeTemplate("python,csharp");
  const { program: programPython, Test: TestPython } = await SimpleTester.compile(testCode);
  const contextPython = await createSdkContextForTester(programPython, {
    emitterName: "@azure-tools/typespec-python",
  });
  strictEqual(getAccess(contextPython, TestPython), "internal");

  const { program: programCsharp, Test: TestCSharp } = await SimpleTester.compile(testCode);
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  strictEqual(getAccess(contextCsharp, TestCSharp), "internal");

  const { program: programJava, Test: TestJava } = await SimpleTester.compile(testCode);
  const contextJava = await createSdkContextForTester(programJava, {
    emitterName: "@azure-tools/typespec-java",
  });
  strictEqual(getAccess(contextJava, TestJava), "public");
});

it("include operation from csharp client", async () => {
  const { program } = await SimpleTester.compile(`
      @service
      namespace MyService {
        model Test {
          prop: string;
        }
        @scope("csharp")
        op func(
          @body body: Test
        ): void;
      }
    `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients.find((x) => x.methods.find((m) => m.name === "func"));
  const model = sdkPackage.models.find((x) => x.name === "Test");
  ok(client);
  ok(model);
});

it("include operation from only csharp client", async () => {
  const { program } = await SimpleTester.compile(`
      @service
      namespace MyService {
        model Test {
          prop: string;
        }
        @scope("csharp")
        op func(
          @body body: Test
        ): void;

        @route("/test")
        op test(
          @body body: Test
        ): void;
      }
    `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-python",
  });
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0];
  ok(client);
  strictEqual(client.methods.length, 1);
  strictEqual(client.methods[0].name, "test");
});

it("exclude operation from csharp client", async () => {
  const { program } = await SimpleTester.compile(`
      @service
      namespace MyService {
        model Test {
          prop: string;
        }
        @scope("!csharp")
        op func(
          @body body: Test
        ): void;
      }
    `);

  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients.find((x) => x.methods.find((m) => m.name === "func"));
  const model = sdkPackage.models.find((x) => x.name === "Test");
  strictEqual(client, undefined);
  strictEqual(model, undefined);
});

describe("negation", () => {
  it("single scope negation", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!csharp")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "Test");
    ok(testModel);
  });

  it("multiple scopes negation", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!(csharp, java)")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "Test");
    ok(testModel);
  });

  it("non-negation scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!(python, java)")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamed");
    ok(testModel);
  });

  it("allow combination of negation scope and normal scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "csharp, !java")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamed");
    ok(testModel);
  });

  it("allow combination of negation scope and normal scope for the same scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!csharp, csharp")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamed");
    ok(testModel);
  });

  it("allow combination of negation scope and normal scope for the same multiple scopes", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!csharp, csharp, python, !python, java")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamed");
    ok(testModel);
  });

  it("allow multiple separated negation scopes", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamed", "!csharp, !java")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "Test");
    ok(testModel);
  });

  it("negation scope override normal scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamedAgain", "!python, !java")
          @clientName("TestRenamed", "csharp")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamedAgain");
    ok(testModel);
  });

  it("normal scope incrementally add", async () => {
    const tsp = `
        @service
        namespace MyService {
          @clientName("TestRenamedAgain", "csharp")
          @clientName("TestRenamed", "!python, !java")
          model Test {
            prop: string;
          }
          @access(Access.internal)
          op func(
            @body body: Test
          ): void;
        }
      `;
    const { program: programCsharp } = await SimpleTester.compile(tsp);
    const contextCsharp = await createSdkContextForTester(programCsharp, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpSdkPackage = contextCsharp.sdkPackage;
    const csharpTestModel = csharpSdkPackage.models.find((x) => x.name === "TestRenamedAgain");
    ok(csharpTestModel);

    const { program: programPython } = await SimpleTester.compile(tsp);
    const contextPython = await createSdkContextForTester(programPython, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonSdkPackage = contextPython.sdkPackage;
    const pythonTestModel = pythonSdkPackage.models.find((x) => x.name === "Test");
    ok(pythonTestModel);
  });

  it("negation scope override negation scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamedAgain", "!python, !java")
          @clientName("TestRenamed", "!go")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamedAgain");
    ok(testModel);
  });

  it("negation scope override normal scope with the same scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamedAgain", "!csharp")
          @clientName("TestRenamed", "csharp")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamed");
    ok(testModel);
  });

  it("normal scope override negation scope with the same scope", async () => {
    const { program } = await SimpleTester.compile(`
        @service
        namespace MyService {
          @clientName("TestRenamedAgain", "csharp")
          @clientName("TestRenamed", "!csharp")
          model Test {
            prop: string;
          }
          op func(
            @body body: Test
          ): void;
        }
      `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const testModel = sdkPackage.models.find((x) => x.name === "TestRenamedAgain");
    ok(testModel);
  });

  it("negation scope override", async () => {
    const spec = `
        @service
        namespace MyService {
          model Test {
            prop: string;
          }
          @scope("!java")
          @scope("!csharp")
          op func(
            @body body: Test
          ): void;
        }
      `;
    const { program: programCsharp } = await SimpleTester.compile(spec);
    const contextCsharp = await createSdkContextForTester(programCsharp, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpSdkPackage = contextCsharp.sdkPackage;
    const csharpSdkClient = csharpSdkPackage.clients.find((x) =>
      x.methods.find((m) => m.name === "func"),
    );
    const csharpSdkModel = csharpSdkPackage.models.find((x) => x.name === "Test");
    ok(csharpSdkClient);
    ok(csharpSdkModel);

    const { program: programJava } = await SimpleTester.compile(spec);
    const contextJava = await createSdkContextForTester(programJava, {
      emitterName: "@azure-tools/typespec-java",
    });
    const javaSdkPackage = contextJava.sdkPackage;
    const javaSdkClient = javaSdkPackage.clients.find((x) =>
      x.methods.find((m) => m.name === "func"),
    );
    const javaSdkModel = javaSdkPackage.models.find((x) => x.name === "Test");
    strictEqual(javaSdkClient, undefined);
    strictEqual(javaSdkModel, undefined);
  });
});

describe("model property scope", () => {
  it("include property for matching scope", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model TestModel {
        @scope("csharp")
        csharpProp: string;
        commonProp: string;
      }
      op func(
        @body body: TestModel
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const model = sdkPackage.models.find((x) => x.name === "TestModel");
    ok(model);
    const csharpProp = model.properties.find((x) => x.name === "csharpProp");
    const commonProp = model.properties.find((x) => x.name === "commonProp");
    ok(csharpProp);
    ok(commonProp);
  });

  it("exclude property from non-matching scope", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model TestModel {
        @scope("csharp")
        csharpProp: string;
        commonProp: string;
      }
      op func(
        @body body: TestModel
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const sdkPackage = context.sdkPackage;
    const model = sdkPackage.models.find((x) => x.name === "TestModel");
    ok(model);
    const csharpProp = model.properties.find((x) => x.name === "csharpProp");
    const commonProp = model.properties.find((x) => x.name === "commonProp");
    strictEqual(csharpProp, undefined);
    ok(commonProp);
  });

  it("exclude property with negation scope", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model TestModel {
        @scope("!csharp")
        internalProp: string;
        commonProp: string;
      }
      op func(
        @body body: TestModel
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const model = sdkPackage.models.find((x) => x.name === "TestModel");
    ok(model);
    const internalProp = model.properties.find((x) => x.name === "internalProp");
    const commonProp = model.properties.find((x) => x.name === "commonProp");
    strictEqual(internalProp, undefined);
    ok(commonProp);
  });

  it("include all properties without scope decorator", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model TestModel {
        prop1: string;
        prop2: int32;
      }
      op func(
        @body body: TestModel
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const model = sdkPackage.models.find((x) => x.name === "TestModel");
    ok(model);
    strictEqual(model.properties.length, 2);
  });

  it("multiple properties with different scopes", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      model TestModel {
        @scope("csharp")
        csharpProp: string;
        @scope("python")
        pythonProp: string;
        @scope("java")
        javaProp: string;
        commonProp: string;
      }
      op func(
        @body body: TestModel
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const sdkPackage = context.sdkPackage;
    const model = sdkPackage.models.find((x) => x.name === "TestModel");
    ok(model);
    const csharpProp = model.properties.find((x) => x.name === "csharpProp");
    const pythonProp = model.properties.find((x) => x.name === "pythonProp");
    const javaProp = model.properties.find((x) => x.name === "javaProp");
    const commonProp = model.properties.find((x) => x.name === "commonProp");
    ok(csharpProp);
    strictEqual(pythonProp, undefined);
    strictEqual(javaProp, undefined);
    ok(commonProp);
  });
});

describe("http parameter scope", () => {
  it("exclude header parameter with negation scope", async () => {
    const mainCode = `
      op func(
        @header("X-Custom-Header")
        @scope("!python")
        customHeader: string;
      ): void;
    `;

    // Python: parameter should be excluded from both method and http operation
    const { program: pythonProgram } = await SimpleTesterWithService.compile(mainCode);
    const pythonContext = await createSdkContextForTester(pythonProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClient = pythonContext.sdkPackage.clients[0];
    ok(pythonClient);
    const pythonMethod = pythonClient.methods[0];
    ok(pythonMethod);
    ok(pythonMethod.kind === "basic");
    // Method parameter should be excluded
    const pythonMethodParam = pythonMethod.parameters.find((x) => x.name === "customHeader");
    strictEqual(pythonMethodParam, undefined);
    // HTTP parameter should be excluded
    const pythonHeaderParam = pythonMethod.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Custom-Header",
    );
    strictEqual(pythonHeaderParam, undefined);

    // C#: parameter should be included in both method and http operation
    const { program: csharpProgram } = await SimpleTesterWithService.compile(mainCode);
    const csharpContext = await createSdkContextForTester(csharpProgram, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpClient = csharpContext.sdkPackage.clients[0];
    ok(csharpClient);
    const csharpMethod = csharpClient.methods[0];
    ok(csharpMethod);
    ok(csharpMethod.kind === "basic");
    // Method parameter should be included
    const csharpMethodParam = csharpMethod.parameters.find((x) => x.name === "customHeader");
    ok(csharpMethodParam);
    // HTTP parameter should be included
    const csharpHeaderParam = csharpMethod.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Custom-Header",
    );
    ok(csharpHeaderParam);
  });

  it("include header parameter for matching scope", async () => {
    const mainCode = `
      op func(
        @header("X-Custom-Header")
        @scope("python")
        customHeader: string;
      ): void;
    `;

    // Python: parameter should be included in both method and http operation
    const { program: pythonProgram } = await SimpleTesterWithService.compile(mainCode);
    const pythonContext = await createSdkContextForTester(pythonProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClient = pythonContext.sdkPackage.clients[0];
    ok(pythonClient);
    const pythonMethod = pythonClient.methods[0];
    ok(pythonMethod);
    ok(pythonMethod.kind === "basic");
    // Method parameter should be included
    const pythonMethodParam = pythonMethod.parameters.find((x) => x.name === "customHeader");
    ok(pythonMethodParam);
    // HTTP parameter should be included
    const pythonHeaderParam = pythonMethod.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Custom-Header",
    );
    ok(pythonHeaderParam);

    // C#: parameter should be excluded from both method and http operation
    const { program: csharpProgram } = await SimpleTesterWithService.compile(mainCode);
    const csharpContext = await createSdkContextForTester(csharpProgram, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpClient = csharpContext.sdkPackage.clients[0];
    ok(csharpClient);
    const csharpMethod = csharpClient.methods[0];
    ok(csharpMethod);
    ok(csharpMethod.kind === "basic");
    // Method parameter should be excluded
    const csharpMethodParam = csharpMethod.parameters.find((x) => x.name === "customHeader");
    strictEqual(csharpMethodParam, undefined);
    // HTTP parameter should be excluded
    const csharpHeaderParam = csharpMethod.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Custom-Header",
    );
    strictEqual(csharpHeaderParam, undefined);
  });

  it("exclude query parameter with negation scope", async () => {
    const mainCode = `
      op func(
        @query("customQuery")
        @scope("!python")
        customQuery: string;
      ): void;
    `;

    // Python: parameter should be excluded from both method and http operation
    const { program: pythonProgram } = await SimpleTesterWithService.compile(mainCode);
    const pythonContext = await createSdkContextForTester(pythonProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClient = pythonContext.sdkPackage.clients[0];
    ok(pythonClient);
    const pythonMethod = pythonClient.methods[0];
    ok(pythonMethod);
    ok(pythonMethod.kind === "basic");
    // Method parameter should be excluded
    const pythonMethodParam = pythonMethod.parameters.find((x) => x.name === "customQuery");
    strictEqual(pythonMethodParam, undefined);
    // HTTP parameter should be excluded
    const pythonQueryParam = pythonMethod.operation.parameters.find(
      (x) => x.kind === "query" && x.serializedName === "customQuery",
    );
    strictEqual(pythonQueryParam, undefined);

    // C#: parameter should be included in both method and http operation
    const { program: csharpProgram } = await SimpleTesterWithService.compile(mainCode);
    const csharpContext = await createSdkContextForTester(csharpProgram, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpClient = csharpContext.sdkPackage.clients[0];
    ok(csharpClient);
    const csharpMethod = csharpClient.methods[0];
    ok(csharpMethod);
    ok(csharpMethod.kind === "basic");
    // Method parameter should be included
    const csharpMethodParam = csharpMethod.parameters.find((x) => x.name === "customQuery");
    ok(csharpMethodParam);
    // HTTP parameter should be included
    const csharpQueryParam = csharpMethod.operation.parameters.find(
      (x) => x.kind === "query" && x.serializedName === "customQuery",
    );
    ok(csharpQueryParam);
  });

  it("include query parameter for matching scope", async () => {
    const mainCode = `
      op func(
        @query("customQuery")
        @scope("python")
        customQuery: string;
      ): void;
    `;

    // Python: parameter should be included in both method and http operation
    const { program: pythonProgram } = await SimpleTesterWithService.compile(mainCode);
    const pythonContext = await createSdkContextForTester(pythonProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClient = pythonContext.sdkPackage.clients[0];
    ok(pythonClient);
    const pythonMethod = pythonClient.methods[0];
    ok(pythonMethod);
    ok(pythonMethod.kind === "basic");
    // Method parameter should be included
    const pythonMethodParam = pythonMethod.parameters.find((x) => x.name === "customQuery");
    ok(pythonMethodParam);
    // HTTP parameter should be included
    const pythonQueryParam = pythonMethod.operation.parameters.find(
      (x) => x.kind === "query" && x.serializedName === "customQuery",
    );
    ok(pythonQueryParam);

    // C#: parameter should be excluded from both method and http operation
    const { program: csharpProgram } = await SimpleTesterWithService.compile(mainCode);
    const csharpContext = await createSdkContextForTester(csharpProgram, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpClient = csharpContext.sdkPackage.clients[0];
    ok(csharpClient);
    const csharpMethod = csharpClient.methods[0];
    ok(csharpMethod);
    ok(csharpMethod.kind === "basic");
    // Method parameter should be excluded
    const csharpMethodParam = csharpMethod.parameters.find((x) => x.name === "customQuery");
    strictEqual(csharpMethodParam, undefined);
    // HTTP parameter should be excluded
    const csharpQueryParam = csharpMethod.operation.parameters.find(
      (x) => x.kind === "query" && x.serializedName === "customQuery",
    );
    strictEqual(csharpQueryParam, undefined);
  });

  it("warn when required header parameter is scoped out", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      op func(
        @header("X-Required-Header")
        @scope("!python")
        requiredHeader: string;
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    expectDiagnostics(context.diagnostics, {
      code: "@azure-tools/typespec-client-generator-core/required-parameter-scoped-out",
      message: `Required parameter "requiredHeader" is scoped out for emitter "python". This may cause runtime errors unless the parameter is provided through other means (e.g., custom headers).`,
    });
    // Parameter should still be excluded from both method and http operation
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);
    const method = client.methods[0];
    ok(method);
    ok(method.kind === "basic");
    // Method parameter should be excluded
    const methodParam = method.parameters.find((x) => x.name === "requiredHeader");
    strictEqual(methodParam, undefined);
    // HTTP parameter should be excluded
    const headerParam = method.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Required-Header",
    );
    strictEqual(headerParam, undefined);
  });

  it("no warning when optional header parameter is scoped out", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      op func(
        @header("X-Optional-Header")
        @scope("!python")
        optionalHeader?: string;
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    // No warning for optional parameters
    const scopedOutWarnings = context.diagnostics.filter(
      (d) => d.code === "@azure-tools/typespec-client-generator-core/required-parameter-scoped-out",
    );
    strictEqual(scopedOutWarnings.length, 0);
    // But parameter should still be excluded from both method and http operation
    const client = context.sdkPackage.clients[0];
    ok(client);
    const method = client.methods[0];
    ok(method);
    ok(method.kind === "basic");
    // Method parameter should be excluded
    const methodParam = method.parameters.find((x) => x.name === "optionalHeader");
    strictEqual(methodParam, undefined);
    // HTTP parameter should be excluded
    const headerParam = method.operation.parameters.find(
      (x) => x.kind === "header" && x.serializedName === "X-Optional-Header",
    );
    strictEqual(headerParam, undefined);
  });

  it("scope out spread body parameter", async () => {
    const mainCode = `
      op func(
        @scope("python")
        a: string;
        b: string;
        c: string;
      ): void;
    `;

    // Python: all parameters should be present
    const { program: pythonProgram } = await SimpleTesterWithService.compile(mainCode);
    const pythonContext = await createSdkContextForTester(pythonProgram, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClient = pythonContext.sdkPackage.clients[0];
    ok(pythonClient);
    const pythonMethod = pythonClient.methods[0];
    ok(pythonMethod);
    ok(pythonMethod.kind === "basic");
    // All method parameters should be present for Python
    ok(pythonMethod.parameters.find((x) => x.name === "a"));
    ok(pythonMethod.parameters.find((x) => x.name === "b"));
    ok(pythonMethod.parameters.find((x) => x.name === "c"));

    // C#: parameter 'a' should be excluded, 'b' and 'c' should be present
    const { program: csharpProgram } = await SimpleTesterWithService.compile(mainCode);
    const csharpContext = await createSdkContextForTester(csharpProgram, {
      emitterName: "@azure-tools/typespec-csharp",
    });
    const csharpClient = csharpContext.sdkPackage.clients[0];
    ok(csharpClient);
    const csharpMethod = csharpClient.methods[0];
    ok(csharpMethod);
    ok(csharpMethod.kind === "basic");
    // Parameter 'a' should be excluded for C#
    strictEqual(
      csharpMethod.parameters.find((x) => x.name === "a"),
      undefined,
    );
    // Parameters 'b' and 'c' should still be present
    ok(csharpMethod.parameters.find((x) => x.name === "b"));
    ok(csharpMethod.parameters.find((x) => x.name === "c"));
  });

  it("scope-excluded parameter type has no usage when only used by excluded param", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      union OptInKeys {
        key1: "key1",
        key2: "key2",
      }

      op func(
        @query commonParam: string,
        @scope("!python")
        @header optInHeader: OptInKeys,
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const sdkPackage = context.sdkPackage;
    // OptInKeys should not appear since it's only used by the excluded parameter
    const optInType = sdkPackage.enums.find((x) => x.name === "OptInKeys");
    strictEqual(optInType, undefined);
  });

  it("scope-excluded parameter type respects @access(internal)", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      @access(Access.internal, "python")
      union OptInKeys {
        key1: "key1",
        key2: "key2",
      }

      op func(
        @query commonParam: string,
        @scope("!python")
        @header optInHeader: OptInKeys,
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const sdkPackage = context.sdkPackage;
    // OptInKeys should not appear since it's excluded from scope and has no other usage
    const optInType = sdkPackage.enums.find((x) => x.name === "OptInKeys");
    strictEqual(optInType, undefined);
  });

  it("type used by both included and excluded parameters stays public", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      union SharedKeys {
        key1: "key1",
        key2: "key2",
      }

      @route("/func")
      op func(
        @scope("!python")
        @header excludedParam: SharedKeys,
      ): void;

      @route("/otherFunc")
      op otherFunc(
        @header includedParam: SharedKeys,
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const sdkPackage = context.sdkPackage;
    // SharedKeys is still used by otherFunc, so it should remain
    const sharedType = sdkPackage.enums.find((x) => x.name === "SharedKeys");
    ok(sharedType);
    strictEqual(sharedType.access, "public");
  });

  it("scope-excluded parameter type does not get public access from operation", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      @usage(Usage.input)
      @access(Access.internal, "python")
      union OptInKeys {
        key1: "key1",
        key2: "key2",
      }

      op func(
        @query commonParam: string,
        @scope("!python")
        @header optInHeader: OptInKeys,
      ): void;
    `);

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const sdkPackage = context.sdkPackage;
    // With @usage forcing it to exist and @access setting internal,
    // it should be internal since the only operation usage is excluded by scope
    const optInType = sdkPackage.enums.find((x) => x.name === "OptInKeys");
    ok(optInType);
    strictEqual(optInType.access, "internal");
  });
});
