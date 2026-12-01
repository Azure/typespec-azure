import "@typespec/http";
import "@typespec/spector";
import "@azure-tools/typespec-client-generator-core";

using TypeSpec.Http;
using Spector;

@scenarioService("/azure/client-generator-core/union-constraints")
@global.Azure.ClientGenerator.Core.clientNamespace(
  "azure.clientgenerator.core.unionconstraints",
  "java"
)
@global.Azure.ClientGenerator.Core.clientNamespace(
  "specs.azure.clientgenerator.core.unionconstraints",
  "python"
)
namespace _Specs_.Azure.ClientGenerator.Core.UnionConstraints;

union FixedNumbers extends int64 {
  one: 1,
  two: 2,
}

union OpenNumbers extends int64 {
  one: 1,
  two: 2,
  int32,
}

union OpenFloats extends float32 {
  one: 1,
  two: 2,
  float32,
}

model NumericValues {
  fixed: FixedNumbers;
  open: OpenNumbers;
  floating: OpenFloats;
  nullable: OpenNumbers | null;
}

@scenario
@scenarioDoc("""
  Send known values of scalar-constrained unions and receive unknown extensible values.
  FixedNumbers remains a fixed int64 enum even though its literals fit in int32.
  OpenNumbers is extensible and retains its int64 constraint despite its narrower int32 variant.
  OpenFloats uses float32 even though its known literals are integers.
  POST with {"fixed": 1, "open": 1, "floating": 1, "nullable": null}.
  Expect 200 with {"fixed": 2, "open": 3, "floating": 1.5, "nullable": 3}.
  """)
@route("/known-values")
@post
op knownValues(@body body: NumericValues): NumericValues;

@scenario
@scenarioDoc("""
  Send unknown extensible numeric values and a non-null nullable union value.
  POST with {"fixed": 2, "open": 3, "floating": 1.5, "nullable": 3}.
  Expect 200 with {"fixed": 1, "open": 1, "floating": 1, "nullable": null}.
  Unknown values must survive serialization, while the nullable union accepts and returns null.
  """)
@route("/unknown-values")
@post
op unknownValues(@body body: NumericValues): NumericValues;
