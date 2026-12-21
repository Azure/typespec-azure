import "@typespec/http";
import "@typespec/spector";
import "@azure-tools/typespec-client-generator-core";

using Http;
using Spector;
using Azure.ClientGenerator.Core;

@service
@server(
  "{service_url}/client/naming/server",
  "Test server",
  {
    @doc("Set to http://localhost:3000.")
    @clientName("endpoint")
    service_url: url,
  }
)
namespace Client.Naming.Server;

@scenario
@scenarioDoc("""
  Supply `endpoint="http://localhost:3000"` to the generated client. The SDK name is
  `endpoint`, but the server template placeholder remains `service_url`.
  Expected request: GET `/client/naming/server` with no query or body.
  Expected response: 204 with no body.
  """)
@get
op renamedEndpoint(): NoContentResponse;
