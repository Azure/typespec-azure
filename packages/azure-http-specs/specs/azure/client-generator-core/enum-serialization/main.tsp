import "@typespec/http";
import "@typespec/spector";
import "@azure-tools/typespec-client-generator-core";

using TypeSpec.Http;
using Spector;

@scenarioService("/azure/client-generator-core/enum-serialization")
@global.Azure.ClientGenerator.Core.clientNamespace(
  "azure.clientgenerator.core.enumserialization",
  "java"
)
@global.Azure.ClientGenerator.Core.clientNamespace(
  "specs.azure.clientgenerator.core.enumserialization",
  "python"
)
namespace _Specs_.Azure.ClientGenerator.Core.EnumSerialization;

enum Status {
  @global.Azure.ClientGenerator.Core.clientName("Unspecified")
  @encodedName("application/json", "unknown")
  @encodedName("application/xml", "Unknown")
  unspecified: 0,

  @encodedName("application/json", "active")
  @encodedName("application/xml", "Active")
  active: 1,

  other: 2,
}

model StatusPayload {
  status: Status;
  initial: Status.unspecified;
  fallback: Status;
}

enum KnownStatus {
  @encodedName("application/json", "wire-ready")
  @encodedName("application/xml", "Ready")
  ready: "ready",

  @encodedName("application/json", "")
  @encodedName("application/xml", "Empty")
  empty,
}

union ExtendedStatus {
  KnownStatus,
  string,
}

model ExtendedStatusPayload {
  known: ExtendedStatus;
  empty: ExtendedStatus;
  `unknown`: ExtendedStatus;
}

enum PetKind {
  @encodedName("application/json", "feline")
  cat: "cat",

  @encodedName("application/json", "canine")
  dog: "dog",
}

@discriminator("kind")
model Pet {
  kind: PetKind;
  name: string;
}

model Cat extends Pet {
  kind: PetKind.cat;
  meows: boolean;
}

model Dog extends Pet {
  kind: PetKind.dog;
  barks: boolean;
}

@scenario
@scenarioDoc("""
  Serialize and deserialize polymorphic models whose enum discriminator wire names differ from their spec tags.
  Cat keeps the spec discriminator tag "cat" but sends "feline"; Dog keeps "dog" but receives "canine".
  POST application/json with {"kind": "feline", "name": "Whiskers", "meows": true}.
  Expect 200 with {"kind": "canine", "name": "Rex", "barks": false}, deserialized as Dog rather than the base Pet.
  """)
@route("/discriminator/json")
@post
op discriminatedJsonRoundTrip(@body body: Pet): Pet;

@scenario
@scenarioDoc("""
  Serialize and deserialize numeric enum values using their JSON wire names, not their client names or numeric values.
  Status.active has client value 1 and JSON wire value "active"; Status.unspecified has client value 0,
  client name Unspecified and JSON wire value "unknown". The undecorated Status.other falls back to 2.
  POST application/json with {"status": "active", "initial": "unknown", "fallback": 2}.
  Expect 200 with the same application/json body.
  """)
@route("/json")
@post
op jsonRoundTrip(@header contentType: "application/json", @body body: StatusPayload): {
  @header contentType: "application/json";
  @body body: StatusPayload;
};

@scenario
@scenarioDoc("""
  Serialize and deserialize the same numeric enum using XML-specific names rather than JSON names.
  Status.active uses Active, Status.unspecified uses Unknown and the undecorated Status.other falls back to 2.
  POST application/xml with <StatusPayload><status>Active</status><initial>Unknown</initial><fallback>2</fallback></StatusPayload>.
  Expect 200 with the same application/xml body.
  """)
@route("/xml")
@post
op xmlRoundTrip(@header contentType: "application/xml", @body body: StatusPayload): {
  @header contentType: "application/xml";
  @body body: StatusPayload;
};

@scenario
@scenarioDoc("""
  Preserve JSON encoded names when flattening an enum into an extensible union.
  KnownStatus.ready retains client value "ready" but uses "wire-ready" on the wire.
  KnownStatus.empty uses an explicitly empty JSON wire value, while unknown values remain unchanged.
  POST application/json with {"known": "wire-ready", "empty": "", "unknown": "custom"}.
  Expect 200 with the same application/json body.
  """)
@route("/extensible/json")
@post
op extensibleJsonRoundTrip(
  @header contentType: "application/json",
  @body body: ExtendedStatusPayload,
): {
  @header contentType: "application/json";
  @body body: ExtendedStatusPayload;
};

@scenario
@scenarioDoc("""
  Preserve XML encoded names when flattening an enum into an extensible union.
  Known values use Ready and Empty, independently of their JSON names, and unknown values remain unchanged.
  POST application/xml with <ExtendedStatusPayload><known>Ready</known><empty>Empty</empty><unknown>custom</unknown></ExtendedStatusPayload>.
  Expect 200 with the same application/xml body.
  """)
@route("/extensible/xml")
@post
op extensibleXmlRoundTrip(
  @header contentType: "application/xml",
  @body body: ExtendedStatusPayload,
): {
  @header contentType: "application/xml";
  @body body: ExtendedStatusPayload;
};
