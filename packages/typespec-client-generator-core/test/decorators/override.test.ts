import { ok, strictEqual } from "assert";

import { expectDiagnosticEmpty, expectDiagnostics } from "@typespec/compiler/testing";
import { describe, it } from "vitest";

import { UsageFlags } from "../../src/interfaces.js";
import {
  AzureCoreBaseTester,
  createClientCustomizationInput,
  createSdkContextForTester,
  SimpleBaseTester,
} from "../tester.js";

it("basic", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
    }

    op func(...Params): void;
    `,
      `
    namespace MyCustomizations;

    op func(params: MyService.Params): void;

    @@override(MyService.func, MyCustomizations.func);
    `,
    ),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;

  const paramsModel = sdkPackage.models.find((x) => x.name === "Params");
  ok(paramsModel);

  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];

  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 2);
  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);
  const paramsParam = method.parameters.find((x) => x.name === "params");
  ok(paramsParam);
  strictEqual(paramsModel, paramsParam.type);

  ok(method.operation.bodyParam);
  strictEqual(method.operation.bodyParam.correspondingMethodParams.length, 1);
  strictEqual(method.operation.bodyParam.correspondingMethodParams[0], paramsParam);
});

it("does not report a response diagnostic for a plain parameter-only override that declares void", async () => {
  // Historically the override operation's declared return type is ignored; a
  // customization operation commonly declares `void` just to satisfy the signature.
  // This must not be treated as an intentional response replacement.
  const diagnostics = await SimpleBaseTester.diagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    model Widget { name: string; }
    @post op func(@body body: Widget): Widget;
    `,
      `
    namespace MyCustomizations;
    op func(params: MyService.Widget): void;
    @@override(MyService.func, MyCustomizations.func);
    `,
    ),
  );

  expectDiagnosticEmpty(
    diagnostics.filter((d) =>
      d.code.startsWith("@azure-tools/typespec-client-generator-core/override-response"),
    ),
  );
});

it("does not report a response diagnostic when a plain override declares an unrelated return type", async () => {
  const diagnostics = await SimpleBaseTester.diagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    @post op func(): string;
    `,
      `
    namespace MyCustomizations;
    op func(): int32;
    @@override(MyService.func, MyCustomizations.func);
    `,
    ),
  );

  expectDiagnosticEmpty(
    diagnostics.filter((d) =>
      d.code.startsWith("@azure-tools/typespec-client-generator-core/override-response"),
    ),
  );
});

it("reports a warning for an intentional void response replacement", async () => {
  const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    @post op func(): string;
    `,
      `
    namespace MyCustomizations;
    @@override(MyService.func, replaceResponseWithVoid(MyService.func));
    `,
    ),
  );

  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-client-generator-core/override-response-replacement",
    severity: "warning",
  });
});

it("reports a warning for an intentional bytes response replacement", async () => {
  const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    @post op func(): string;
    `,
      `
    namespace MyCustomizations;
    #suppress "experimental-feature" "testing replaceResponseWithBytes"
    @@override(MyService.func, replaceResponseWithBytes(MyService.func));
    `,
    ),
  );

  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-client-generator-core/override-response-replacement",
    severity: "warning",
  });
});

it("basic with scope", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    op func(params: MyService.Params): void;

    @@override(MyService.func, MyCustomizations.func, "csharp");
    `;
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-python",
  });
  // python scope, so shouldn't be overridden

  ok(context.sdkPackage.models.find((x) => x.name === "Params"));
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];
  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 3);

  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);

  const fooParam = method.parameters.find((x) => x.name === "foo");
  ok(fooParam);

  const barParam = method.parameters.find((x) => x.name === "bar");
  ok(barParam);

  const httpOp = method.operation;
  strictEqual(httpOp.parameters.length, 1);
  strictEqual(httpOp.parameters[0].correspondingMethodParams[0], contentTypeParam);

  ok(httpOp.bodyParam);
  strictEqual(httpOp.bodyParam.correspondingMethodParams.length, 2);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[0], fooParam);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[1], barParam);

  const { program: programCsharp } = await SimpleBaseTester.compile(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  const contextCsharp = await createSdkContextForTester(programCsharp, {
    emitterName: "@azure-tools/typespec-csharp",
  });
  // csharp scope, so should be overridden
  const paramModel = contextCsharp.sdkPackage.models.find((x) => x.name === "Params");
  ok(paramModel);

  const sdkPackageWithCsharp = contextCsharp.sdkPackage;
  strictEqual(sdkPackageWithCsharp.clients.length, 1);

  strictEqual(sdkPackageWithCsharp.clients[0].methods.length, 1);
  const methodWithCsharp = sdkPackageWithCsharp.clients[0].methods[0];
  strictEqual(methodWithCsharp.kind, "basic");
  strictEqual(methodWithCsharp.name, "func");
  strictEqual(methodWithCsharp.parameters.length, 2);
  const contentTypeParamWithCsharp = methodWithCsharp.parameters.find(
    (x) => x.name === "contentType",
  );
  ok(contentTypeParamWithCsharp);

  const paramsParamWithCsharp = methodWithCsharp.parameters.find((x) => x.name === "params");
  ok(paramsParamWithCsharp);
  strictEqual(paramModel, paramsParamWithCsharp.type);

  const httpOpWithCsharp = methodWithCsharp.operation;
  strictEqual(httpOpWithCsharp.parameters.length, 1);
  strictEqual(
    httpOpWithCsharp.parameters[0].correspondingMethodParams[0],
    contentTypeParamWithCsharp,
  );
  ok(httpOpWithCsharp.bodyParam);
  strictEqual(httpOpWithCsharp.bodyParam.correspondingMethodParams.length, 1);
  strictEqual(httpOpWithCsharp.bodyParam.correspondingMethodParams[0], paramsParamWithCsharp);
});

it("regrouping", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
      fooBar: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    model ParamsCustomized {
      ...PickProperties<MyService.Params, "foo" | "bar">;
    }

    op func(params: MyCustomizations.ParamsCustomized, ...PickProperties<MyService.Params, "fooBar">): void;

    @@override(MyService.func, MyCustomizations.func);
    `;
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  const context = await createSdkContextForTester(program, {
    emitterName: "@azure-tools/typespec-python",
  });

  // runner has python scope, so shouldn't be overridden

  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];
  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 3);

  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);

  const paramsParam = method.parameters.find((x) => x.name === "params");
  ok(paramsParam);

  const fooBarParam = method.parameters.find((x) => x.name === "fooBar");
  ok(fooBarParam);

  const httpOp = method.operation;
  strictEqual(httpOp.parameters.length, 1);
  strictEqual(httpOp.parameters[0].correspondingMethodParams[0], contentTypeParam);

  strictEqual(sdkPackage.models.length, 2);
  const paramsModel = sdkPackage.models.find((x) => x.name === "Params");
  ok(paramsModel);
  strictEqual(paramsModel.usage, UsageFlags.Spread | UsageFlags.Json);
  const paramsCustomizedModel = sdkPackage.models.find((x) => x.name === "ParamsCustomized");
  ok(paramsCustomizedModel);
  strictEqual(paramsCustomizedModel.usage, UsageFlags.Input);

  ok(httpOp.bodyParam);
  strictEqual(httpOp.bodyParam.correspondingMethodParams.length, 3);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[0], paramsCustomizedModel.properties[0]);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[1], paramsCustomizedModel.properties[1]);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[2], fooBarParam);
});

it("remove optional parameter", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar?: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    model ParamsCustomized {
      ...PickProperties<MyService.Params, "foo">;
    }

    op func(params: MyCustomizations.ParamsCustomized): void;

    @@override(MyService.func, MyCustomizations.func);
    `;
  const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  expectDiagnosticEmpty(diagnostics);

  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  const context = await createSdkContextForTester(program);

  ok(context.sdkPackage.models.find((x) => x.name === "Params"));
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];
  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 2);

  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);

  const paramsParam = method.parameters.find((x) => x.name === "params");
  ok(paramsParam);
  strictEqual(paramsParam.type.kind, "model");

  const httpOp = method.operation;
  strictEqual(httpOp.parameters.length, 1);
  strictEqual(httpOp.parameters[0].correspondingMethodParams[0], contentTypeParam);

  ok(httpOp.bodyParam);
  strictEqual(httpOp.bodyParam.correspondingMethodParams.length, 1);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[0], paramsParam.type.properties[0]);
});

it("remove optional parameter flip", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo?: string;
      bar: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    model ParamsCustomized {
      ...PickProperties<MyService.Params, "bar">;
    }

    op func(params: MyCustomizations.ParamsCustomized): void;

    @@override(MyService.func, MyCustomizations.func);
    `;
  const [{ program }, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  const context = await createSdkContextForTester(program);
  expectDiagnosticEmpty(diagnostics);

  ok(context.sdkPackage.models.find((x) => x.name === "Params"));
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];
  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 2);

  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);

  const paramsParam = method.parameters.find((x) => x.name === "params");
  ok(paramsParam);
  strictEqual(paramsParam.type.kind, "model");

  const httpOp = method.operation;
  strictEqual(httpOp.parameters.length, 1);
  strictEqual(httpOp.parameters[0].correspondingMethodParams[0], contentTypeParam);

  ok(httpOp.bodyParam);
  strictEqual(httpOp.bodyParam.correspondingMethodParams.length, 1);
  strictEqual(httpOp.bodyParam.correspondingMethodParams[0], paramsParam.type.properties[0]);
});

it("params mismatch but same type", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    model ParamsCustomized {
      foo: string;
      bar: string;
    }

    op func(params: MyCustomizations.ParamsCustomized): void;

    @@override(MyService.func, MyCustomizations.func);
    `;
  const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(mainCode, customizationCode),
  );

  strictEqual(diagnostics.length, 0);
});

it("remove required parameter", async () => {
  const mainCode = `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
    }

    op func(...Params): void;
    `;

  const customizationCode = `
    namespace MyCustomizations;

    model ParamsCustomized {
      foo: string;
    }

    op func(params: MyCustomizations.ParamsCustomized): void;

    @@override(MyService.func, MyCustomizations.func);
    `;
  const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(mainCode, customizationCode),
  );
  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-client-generator-core/override-parameters-mismatch",
    message:
      'Method "func" has different parameters definition from the override operation. Please check the parameter defined in the override operation: "bar".',
  });
});

it("recursive params", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    model Params {
      foo: string;
      params: Params[];
    }

    op func(...Params): void;
    `,
      `
    namespace MyCustomizations;

    op func(input: MyService.Params): void;

    @@override(MyService.func, MyCustomizations.func);
    `,
    ),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;

  const paramsModel = sdkPackage.models.find((x) => x.name === "Params");
  ok(paramsModel);

  const client = sdkPackage.clients[0];
  strictEqual(client.methods.length, 1);
  const method = client.methods[0];

  strictEqual(method.kind, "basic");
  strictEqual(method.name, "func");
  strictEqual(method.parameters.length, 2);
  const contentTypeParam = method.parameters.find((x) => x.name === "contentType");
  ok(contentTypeParam);
  const inputParam = method.parameters.find((x) => x.name === "input");
  ok(inputParam);
  strictEqual(paramsModel, inputParam.type);

  ok(method.operation.bodyParam);
  strictEqual(method.operation.bodyParam.correspondingMethodParams.length, 1);
  strictEqual(method.operation.bodyParam.correspondingMethodParams[0], inputParam);
});

it("core template", async () => {
  const { program } = await AzureCoreBaseTester.compile(
    createClientCustomizationInput(
      `
    @server("http://localhost:3000", "endpoint")
    @service
    @versioned(Versions)
    namespace My.Service;

      enum Versions { v1  }

      model Params {
        foo: string;
        params: Params[];
      }

      @route("/template")
      op templateOp is Azure.Core.RpcOperation<
        Params,
        Params
      >;
    `,
      `
    namespace My.Customizations;

    op templateOp(params: My.Service.Params, ...Azure.Core.Foundations.ApiVersionParameter): My.Service.Params;

    @@override(My.Service.templateOp, My.Customizations.templateOp);
    `,
      ["@azure-tools/typespec-azure-core"],
      ["Azure.Core"],
    ),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = sdkPackage.clients[0].methods[0];
  strictEqual(method.parameters.length, 3);
  ok(method.parameters.find((x) => x.name === "contentType"));
  ok(method.parameters.find((x) => x.name === "accept"));

  const paramsParam = method.parameters.find((x) => x.name === "params");
  ok(paramsParam);
  strictEqual(paramsParam.type.kind, "model");
  strictEqual(paramsParam.type.name, "Params");
});

it("remove optional query param", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace KeyVault;

    op getSecrets(@query("maxresults") maxresults?: int32): void;
    `,
      `
    op listSecretProperties(): void;
    @@override(KeyVault.getSecrets, listSecretProperties);
    `,
    ),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = sdkPackage.clients[0].methods[0];
  strictEqual(method.parameters.length, 0);
  strictEqual(method.operation.parameters.length, 1);
  strictEqual(method.operation.parameters[0].name, "maxresults");
  strictEqual(method.operation.parameters[0].correspondingMethodParams.length, 0);
});

it("remove optional query param and add secret name", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace KeyVault;

    @route("/secrets/{secret-name}/versions")
    op getSecretVersions(
      @path("secret-name")
      secretName: string,

      @query("maxresults")
      maxresults?: int32
    ): void;
    `,
      `
    @route("/secrets/{secret-name}/versions")
    op listSecretPropertiesVersions(@path("secret-name") secretName: string): void;
    @@override(KeyVault.getSecretVersions, listSecretPropertiesVersions);
    `,
    ),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = sdkPackage.clients[0].methods[0];
  strictEqual(method.parameters.length, 1);
  strictEqual(method.parameters[0].name, "secretName");
  strictEqual(method.operation.parameters.length, 2);
  const secretNameParam = method.operation.parameters.find((x) => x.name === "secretName");
  ok(secretNameParam);
  strictEqual(secretNameParam.correspondingMethodParams.length, 1);
  strictEqual(secretNameParam.correspondingMethodParams[0], method.parameters[0]);
  const maxResultsParam = method.operation.parameters.find((x) => x.name === "maxresults");
  ok(maxResultsParam);
  strictEqual(maxResultsParam.correspondingMethodParams.length, 0);
  strictEqual(maxResultsParam.name, "maxresults");
});

it("reports diagnostic when override parameter is missing @path", async () => {
  const [_, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;

    @route("/items/{itemId}")
    op getItem(@path itemId: string): void;
    `,
      `
    namespace MyCustomizations;

    op getItemOverride(itemId: string): void;

    @@override(MyService.getItem, MyCustomizations.getItemOverride);
    `,
    ),
  );
  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-client-generator-core/override-parameters-mismatch",
  });
});

it("does not report missing @path when the parameter is not a realized path parameter", async () => {
  // A parameter can carry the `@path` decorator in the type graph (for example
  // inside a body model) without being realized as a path parameter in the
  // operation's actual route. Dropping `@path` from such a parameter in the
  // override must not report an override-parameters-mismatch diagnostic.
  const [_, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;

    model Body {
      @path name: string;
      value: string;
    }

    @route("/items")
    @post
    op create(@body body: Body): void;
    `,
      `
    namespace MyCustomizations;

    op createOverride(name: string, value: string): void;

    @@override(MyService.create, MyCustomizations.createOverride);
    `,
    ),
  );
  ok(
    !diagnostics.some(
      (d) => d.code === "@azure-tools/typespec-client-generator-core/override-parameters-mismatch",
    ),
  );
});

it("does not report mismatch when the override adds parameters", async () => {
  // Overrides are allowed to add parameters. Matching parameters by name (rather
  // than by sorted position) ensures an added parameter does not shift the
  // remaining parameters out of alignment and produce a false mismatch.
  const [_, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;

    @route("/items/{itemId}")
    op getItem(@path itemId: string, @query filter: string): void;
    `,
      `
    namespace MyCustomizations;

    op getItemOverride(@path itemId: string, @query filter: string, extra: string): void;

    @@override(MyService.getItem, MyCustomizations.getItemOverride);
    `,
    ),
  );
  expectDiagnosticEmpty(diagnostics);
});

it("matches parameters by name when the override reorders and adds parameters", async () => {
  // The override declares the original parameters in a different order and adds
  // an extra parameter. Name-based matching must still pair each original
  // parameter with its override counterpart without reporting a mismatch.
  const [_, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
    createClientCustomizationInput(
      `
    @service
    namespace MyService;
    model Params {
      foo: string;
      bar: string;
    }

    op func(...Params): void;
    `,
      `
    namespace MyCustomizations;

    op func(added: string, bar: string, foo: string): void;

    @@override(MyService.func, MyCustomizations.func);
    `,
    ),
  );
  expectDiagnosticEmpty(diagnostics);
});

describe("@clientName", () => {
  it("original method", async () => {
    const { program } = await SimpleBaseTester.compile(
      createClientCustomizationInput(
        `
      @service
      namespace KeyVault;

      op getSecret(@query("secret-name") secretName: string): void;
      `,
        `
      op getSecretOverride(@query("secret-name") secretName: string): void;
      @@override(KeyVault.getSecret, getSecretOverride);
      @@clientName(KeyVault.getSecret, "listSecretProperties");
      `,
      ),
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const method = sdkPackage.clients[0].methods[0];
    strictEqual(method.parameters.length, 1);
    strictEqual(method.name, "listSecretProperties");
  });
  it("override method", async () => {
    const [{ program }, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
      createClientCustomizationInput(
        `
      @service
      namespace KeyVault;

      op getSecret(@query("secret-name") secretName: string): void;
      `,
        `
      op getSecretOverride(@query("secret-name") secretName: string): void;
      @@override(KeyVault.getSecret, getSecretOverride);
      @@clientName(getSecretOverride, "listSecretProperties");
      `,
      ),
    );
    const context = await createSdkContextForTester(program);
    expectDiagnostics(diagnostics, {
      code: "@azure-tools/typespec-client-generator-core/client-name-ineffective",
      message:
        'Application of @clientName decorator to listSecretProperties is not effective because it is applied to the override method. Please apply it on the original method definition "getSecret" instead.',
    });
    const sdkPackage = context.sdkPackage;
    const method = sdkPackage.clients[0].methods[0];
    strictEqual(method.parameters.length, 1);
    strictEqual(method.name, "getSecret");
  });

  it("override parameter", async () => {
    const { program } = await SimpleBaseTester.compile(
      createClientCustomizationInput(
        `
      @service
      namespace KeyVault;

      op getSecret(@query("secret-name") secretName: string): void;
      `,
        `
      alias OverrideParameters = {
        @query("secret-name") secretName: string,
      };
      
      op getSecretOverride(...OverrideParameters): void;
      @@override(KeyVault.getSecret, getSecretOverride);
      @@clientName(OverrideParameters.secretName, "secretNameOverride");
      `,
      ),
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const method = sdkPackage.clients[0].methods[0];
    strictEqual(method.parameters.length, 1);
    strictEqual(method.parameters[0].name, "secretNameOverride");
  });
});
