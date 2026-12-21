import "@typespec/http";
import "@typespec/spector";

using Http;
using Spector;

@scenarioService("/azure/example/escaped-braces")
namespace Azure.Example.EscapedBraces;

model LiteralTemplate {
  template: string;
}

@scenario
@scenarioDoc("""
  Generate samples from the unified YAML example at examples.yaml#literal-braces.
  This service is unversioned. Doubled braces escape literal text, including `{{api-version}}`;
  they must not trigger API-version substitution or remain doubled in generated samples.
  Expected request: POST `/azure/example/escaped-braces` with JSON
  `{"template":"{api-version}/{widget}"}`.
  Expected response: 200 with the same JSON body.
  """)
@post
op echo(@body body: LiteralTemplate): LiteralTemplate;
