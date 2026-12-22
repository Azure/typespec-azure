import { ok, strictEqual } from "assert";

import { it } from "vitest";

import type {
  SdkArrayType,
  SdkHttpOperation,
  SdkModelType,
  SdkServiceMethod,
} from "../../src/interfaces.js";
import { UsageFlags } from "../../src/interfaces.js";
import {
  createSdkContextForTester,
  SimpleTesterWithService,
  XmlTesterWithBuiltInService,
} from "../tester.js";
import { getServiceMethodOfClient } from "../utils.js";

it("default input json serialization option", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    model Blob {
      id: string;
    }

    op test(@body body: Blob): void;
  `);
  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  strictEqual(models[0].serializationOptions.json?.name, "Blob");
  strictEqual(models[0].properties[0].kind, "property");
  strictEqual(models[0].properties[0].serializationOptions.json?.name, "id");
});

it("default output json serialization option", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    model Blob {
      id: string;
    }

    op test(): Blob;
  `);
  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  strictEqual(models[0].serializationOptions.json?.name, "Blob");
  strictEqual(models[0].properties[0].kind, "property");
  strictEqual(models[0].properties[0].serializationOptions.json?.name, "id");
});

it("json serialization with @encodedName", async () => {
  const { program } = await SimpleTesterWithService.compile(`
    model Blob {
      @encodedName("application/json", "newId")
      id: string;
    }

    op test(): Blob;
  `);
  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  strictEqual(models[0].serializationOptions.json?.name, "Blob");
  strictEqual(models[0].properties[0].kind, "property");
  strictEqual(models[0].properties[0].serializationOptions.json?.name, "newId");
});

it.each(["filter", "filter*"])("query object {%s} serialization options", async (expansion) => {
  const { program } = await SimpleTesterWithService.compile(`
    model BaseFilter {
      @encodedName("application/json", "display-name") name: string;
    }
    model Filter extends BaseFilter {
      @clientName("total") count: int32;
      @encodedName("application/xml", "xmlEnabled") enabled: boolean;
    }
    @route("/items{?${expansion}}")
    op test(filter?: Filter): void;
  `);
  const context = await createSdkContextForTester(program);
  const method = getServiceMethodOfClient(context.sdkPackage);
  const model = method.parameters[0].type;
  strictEqual(model.kind, "model");
  strictEqual(model.usage, UsageFlags.Input);
  strictEqual(model.serializationOptions.json, undefined);
  strictEqual(model.serializationOptions.xml, undefined);
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].name, "total");
  strictEqual(model.properties[0].serializationOptions.json, undefined);
  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.json, undefined);
  strictEqual(model.properties[1].serializationOptions.xml?.name, "xmlEnabled");
  ok(model.baseModel);
  strictEqual(model.baseModel.properties[0].kind, "property");
  strictEqual(model.baseModel.properties[0].serializationOptions.json?.name, "display-name");
});

it.each(["query", "path", "header", "cookie"])(
  "%s parameter preserves explicit serialization options",
  async (location) => {
    const { program } = await SimpleTesterWithService.compile(`
      enum Choice {
        @encodedName("application/json", "json-active") active: "active",
        @encodedName("application/xml", "xml-inactive") inactive: "inactive",
      }
      @route("${location === "path" ? "/items/{value}" : "/items"}")
      op test(@${location} value: Choice): void;
    `);
    const context = await createSdkContextForTester(program);
    const method = getServiceMethodOfClient(context.sdkPackage);
    const type = method.parameters[0].type;
    strictEqual(type.kind, "enum");
    strictEqual(type.usage, UsageFlags.Input);
    strictEqual(type.values[0].serializationOptions?.json?.name, "json-active");
    strictEqual(type.values[0].serializationOptions?.xml, undefined);
    strictEqual(type.values[1].serializationOptions?.json, undefined);
    strictEqual(type.values[1].serializationOptions?.xml?.name, "xml-inactive");
  },
);

it("@attribute", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Blob {
      @attribute id: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Blob};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "Blob");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "id");
  strictEqual(model.properties[0].serializationOptions.xml?.attribute, true);
});

it("@name", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @name("XmlBook")
    model Book {
      @name("XmlId") id: string;
      content: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Book};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlBook");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "XmlId");
});

it("xml operation with mixed explicit and default property names", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Container {
      @Xml.name("XmlId")
      id: string;
      value: string;
      @encodedName("application/xml", "XmlContent")
      content: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Container};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "Container");

  // Property with @Xml.name gets the explicit name
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "XmlId");

  // Property without any xml decorator gets the property name as xml name
  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.xml?.name, "value");

  // Property with @encodedName gets the encoded name
  strictEqual(model.properties[2].kind, "property");
  strictEqual(model.properties[2].serializationOptions.xml?.name, "XmlContent");
});

it("xml operation model without any xml decorators uses default names", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Container {
      id: string;
      value: string;
      content: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Container};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  // Model without any xml decorator gets the model name as xml name
  strictEqual(model.serializationOptions.xml?.name, "Container");

  // All properties without any xml decorator get property names as xml names
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "id");

  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.xml?.name, "value");

  strictEqual(model.properties[2].kind, "property");
  strictEqual(model.properties[2].serializationOptions.xml?.name, "content");
});

it("@ns", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @ns("https://example.com/ns1", "ns1")
    model Foo {
      @ns("https://example.com/ns1", "ns1")
      bar1: string;
    
      @ns("https://example.com/ns2", "ns2")
      bar2: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Foo};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.ns?.namespace, "https://example.com/ns1");
  strictEqual(model.serializationOptions.xml?.ns?.prefix, "ns1");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(
    model.properties[0].serializationOptions.xml?.ns?.namespace,
    "https://example.com/ns1",
  );
  strictEqual(model.properties[0].serializationOptions.xml?.ns?.prefix, "ns1");
  strictEqual(model.properties[1].kind, "property");
  strictEqual(
    model.properties[1].serializationOptions.xml?.ns?.namespace,
    "https://example.com/ns2",
  );
  strictEqual(model.properties[1].serializationOptions.xml?.ns?.prefix, "ns2");
});

it("@nsDeclarations", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @Xml.nsDeclarations
    enum Namespaces {
      ns1: "https://example.com/ns1",
      ns2: "https://example.com/ns2",
    }
    
    @Xml.ns(Namespaces.ns1)
    model Foo {
      @Xml.ns(Namespaces.ns1)
      bar1: string;
    
      @Xml.ns(Namespaces.ns2)
      bar2: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Foo};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.ns?.namespace, "https://example.com/ns1");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(
    model.properties[0].serializationOptions.xml?.ns?.namespace,
    "https://example.com/ns1",
  );
  strictEqual(model.properties[1].kind, "property");
  strictEqual(
    model.properties[1].serializationOptions.xml?.ns?.namespace,
    "https://example.com/ns2",
  );
});

it("@unwrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Pet {
      @unwrapped tags: string[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
});

it("array of primitive types unwrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      tags: string[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "tags");
});

it("array of primitive types unwrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      @encodedName("application/xml", "ItemsTags")
      tags: string[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "ItemsTags");
});

it("array of primitive types wrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      tags: string[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "string");
});

it("array of primitive types wrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @encodedName("application/xml", "ItemsTags")
      tags: string[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "string");
});

it("array of scalar types unwrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    scalar tag extends string;

    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      tags: tag[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "tags");
});

it("array of scalar types unwrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    scalar tag extends string;

    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      @encodedName("application/xml", "ItemsTags")
      tags: tag[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "ItemsTags");
});

it("array of scalar types wrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    scalar tag extends string;

    @encodedName("application/xml", "XmlPet")
    model Pet {
      tags: tag[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "tag");
});

it("array of scalar types wrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "ItemsName")
    scalar tag extends string;

    @encodedName("application/xml", "XmlPet")
    model Pet {
      @encodedName("application/xml", "ItemsTags")
      tags: tag[];
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "ItemsName");
});

it("array of complex type unwrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      tags: Tag[];
    }

    @encodedName("application/xml", "XmlTag")
    model Tag {
      name: string;
    }
      
    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 2);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "tags");
});

it("array of complex type unwrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @Xml.unwrapped
      @encodedName("application/xml", "ItemsTag")
      tags: Tag[];
    }

    @encodedName("application/xml", "XmlTag")
    model Tag {
      name: string;
    }
      
    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 2);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTag");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "ItemsTag");
});

it("array of complex type wrapped", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      tags: Tag[];
    }

    model Tag {
      name: string;
    }
      
    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 2);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "tags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "Tag");
});

it("array of complex type wrapped with rename", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlPet")
    model Pet {
      @encodedName("application/xml", "ItemsTags")
      tags: Tag[];
    }

    @encodedName("application/xml", "XmlTag")
    model Tag {
      name: string;
    }
      
    op test(): {@header("content-type") contentType: "application/xml"; @body body: Pet};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 2);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlPet");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "ItemsTags");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, false);
  strictEqual(model.properties[0].serializationOptions.xml?.itemsName, "XmlTag");
});

it("orphan model with xml serialization", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output)
    @encodedName("application/xml", "XmlTag")
    model Tag {
      @Xml.name("XmlName")
      name: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlTag");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "XmlName");
});

it("orphan model xml property without explicit @Xml.name uses property name", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output)
    @encodedName("application/xml", "XmlTag")
    model Tag {
      value: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlTag");
  strictEqual(model.properties[0].kind, "property");
  // Property without @Xml.name should still get xml serialization options with property name as xml name
  strictEqual(model.properties[0].serializationOptions.xml?.name, "value");
});

it("orphan model xml with mixed explicit and default property names", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output)
    @encodedName("application/xml", "XmlContainer")
    model Container {
      @Xml.name("XmlId")
      id: string;
      value: string;
      @encodedName("application/xml", "XmlContent")
      content: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlContainer");

  // Property with @Xml.name gets the explicit name
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "XmlId");

  // Property without any xml decorator gets the property name as xml name
  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.xml?.name, "value");

  // Property with @encodedName gets the encoded name
  strictEqual(model.properties[2].kind, "property");
  strictEqual(model.properties[2].serializationOptions.xml?.name, "XmlContent");
});

it("orphan model with json serialization", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output)
    model Tag {
      @encodedName("application/json", "rename")
      name: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.json?.name, "rename");
});

it("@unwrapped for string property", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output)
    model BlobName {
      @unwrapped content: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "content");
  strictEqual(model.properties[0].serializationOptions.xml?.unwrapped, true);
});

it("different xml content type", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlTag")
    model Tag {
      @Xml.name("XmlName")
      name: string;
    }

    op test(): {@header("content-type") contentType: "text/xml; charset=utf-8"; @body body: Tag};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.serializationOptions.xml?.name, "XmlTag");
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "XmlName");
});

it("different json content type", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Tag {
      @encodedName("application/json", "rename")
      name: string;
    }

    op test(): {@header("content-type") contentType: "application/json; serialization=json"; @body body: Tag};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.json?.name, "rename");
});

it("model used in both json and xml operations gets both serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Container {
      @encodedName("application/json", "jsonId")
      @encodedName("application/xml", "xmlId")
      id: string;
      value: string;
    }

    op jsonOp(@body body: Container): void;
    op xmlOp(): {@header("content-type") contentType: "application/xml"; @body body: Container};
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];

  // Model gets both json and xml serialization options
  strictEqual(model.serializationOptions.json?.name, "Container");
  strictEqual(model.serializationOptions.xml?.name, "Container");

  // Property with both @encodedName decorators gets different names for json and xml
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.json?.name, "jsonId");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "xmlId");

  // Property without decorators gets property name as both json and xml names
  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.json?.name, "value");
  strictEqual(model.properties[1].serializationOptions.xml?.name, "value");
});

it("orphan model with both json and xml usage gets both serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @usage(Usage.input | Usage.output | Usage.json | Usage.xml)
    model Container {
      @encodedName("application/json", "jsonId")
      @encodedName("application/xml", "xmlId")
      id: string;
      value: string;
    }
  `);

  const context = await createSdkContextForTester(program);
  const models = context.sdkPackage.models;
  strictEqual(models.length, 1);
  const model = models[0];

  // Orphan model with both usages gets both json and xml serialization options
  strictEqual(model.serializationOptions.json?.name, "Container");
  strictEqual(model.serializationOptions.xml?.name, "Container");

  // Property with both @encodedName decorators gets different names for json and xml
  strictEqual(model.properties[0].kind, "property");
  strictEqual(model.properties[0].serializationOptions.json?.name, "jsonId");
  strictEqual(model.properties[0].serializationOptions.xml?.name, "xmlId");

  // Property without decorators gets property name as both json and xml names
  strictEqual(model.properties[1].kind, "property");
  strictEqual(model.properties[1].serializationOptions.json?.name, "value");
  strictEqual(model.properties[1].serializationOptions.xml?.name, "value");
});

it("body param with basic type has json serialization options", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    op test(@header("content-type") contentType: "application/json", @body body: int32): void;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  ok(bodyParam.serializationOptions.json);
  strictEqual(bodyParam.serializationOptions.json.name, "body");
  strictEqual(bodyParam.serializationOptions.xml, undefined);
});

it("body param with model type has json serialization options", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    model Blob {
      id: string;
    }

    op test(@body body: Blob): void;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  ok(bodyParam.serializationOptions.json);
  strictEqual(bodyParam.serializationOptions.json.name, "body");
  strictEqual(bodyParam.serializationOptions.xml, undefined);
});

it("body param serialization options uses serialized name", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    op test(
      @header("content-type") contentType: "application/json",
      @body @encodedName("application/json", "test") param: int32,
    ): void;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  ok(bodyParam.serializationOptions.json);
  strictEqual(bodyParam.serializationOptions.json.name, "test");
});

it("response with basic type has json serialization options", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    op test(): {@header("content-type") contentType: "application/json"; @body body: int32};
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const response = (method as SdkServiceMethod<SdkHttpOperation>).operation.responses[0];
  ok(response);
  ok(response.serializationOptions.json);
  strictEqual(response.serializationOptions.xml, undefined);
});

it("response with model type has json serialization options", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    model Blob {
      id: string;
    }

    op test(): Blob;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const response = (method as SdkServiceMethod<SdkHttpOperation>).operation.responses[0];
  ok(response);
  ok(response.serializationOptions.json);
  strictEqual(response.serializationOptions.xml, undefined);
});

it("body param with xml content type has xml serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Blob {
      id: string;
    }

    op test(@header("content-type") contentType: "application/xml", @body body: Blob): void;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  ok(bodyParam.serializationOptions.xml);
  strictEqual(bodyParam.serializationOptions.xml.name, "body");
  strictEqual(bodyParam.serializationOptions.json, undefined);
});

it("response with xml content type has xml serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model Blob {
      id: string;
    }

    op test(): {@header("content-type") contentType: "application/xml"; @body body: Blob};
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const response = (method as SdkServiceMethod<SdkHttpOperation>).operation.responses[0];
  ok(response);
  ok(response.serializationOptions.xml);
  strictEqual(response.serializationOptions.json, undefined);
});

it("response without body has empty serialization options", async function () {
  const { program } = await SimpleTesterWithService.compile(`
    op test(): void;
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const method = getServiceMethodOfClient(sdkPackage);
  const response = (method as SdkServiceMethod<SdkHttpOperation>).operation.responses[0];
  ok(response);
  strictEqual(response.serializationOptions.json, undefined);
  strictEqual(response.serializationOptions.xml, undefined);
});

it("array model with @Xml.name keeps its xml serialization options (#3978)", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @Xml.name("SignedIdentifiers")
    model SignedIdentifiers is SignedIdentifier[];

    @Xml.name("SignedIdentifier")
    model SignedIdentifier {
      @Xml.name("Id")
      id: string;
    }

    op test(@header("content-type") contentType: "application/xml", @body body: SignedIdentifiers): void;
  `);
  const context = await createSdkContextForTester(program);
  const method = getServiceMethodOfClient(context.sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  const bodyType = bodyParam.type as SdkArrayType;
  strictEqual(bodyType.kind, "array");
  strictEqual(bodyType.serializationOptions?.xml?.name, "SignedIdentifiers");
  const itemType = bodyType.valueType as SdkModelType;
  strictEqual(itemType.kind, "model");
  strictEqual(itemType.serializationOptions.xml?.name, "SignedIdentifier");
});

it("array model with @encodedName keeps its xml serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    @encodedName("application/xml", "XmlSignedIdentifiers")
    model SignedIdentifiers is SignedIdentifier[];

    model SignedIdentifier {
      id: string;
    }

    op test(@header("content-type") contentType: "application/xml", @body body: SignedIdentifiers): void;
  `);
  const context = await createSdkContextForTester(program);
  const method = getServiceMethodOfClient(context.sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  const bodyType = bodyParam.type as SdkArrayType;
  strictEqual(bodyType.kind, "array");
  strictEqual(bodyType.serializationOptions?.xml?.name, "XmlSignedIdentifiers");
});

it("array model without explicit serialization decorators has no serialization options", async function () {
  const { program } = await XmlTesterWithBuiltInService.compile(`
    model SignedIdentifiers is SignedIdentifier[];

    model SignedIdentifier {
      id: string;
    }

    op test(@header("content-type") contentType: "application/xml", @body body: SignedIdentifiers): void;
  `);
  const context = await createSdkContextForTester(program);
  const method = getServiceMethodOfClient(context.sdkPackage);
  const bodyParam = (method as SdkServiceMethod<SdkHttpOperation>).operation.bodyParam;
  ok(bodyParam);
  const bodyType = bodyParam.type as SdkArrayType;
  strictEqual(bodyType.kind, "array");
  strictEqual(bodyType.serializationOptions, undefined);
});
