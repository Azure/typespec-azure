import "@typespec/http";
import "@typespec/spector";
import "@azure-tools/typespec-client-generator-core";

using TypeSpec.Http;
using Spector;
using Azure.ClientGenerator.Core;

@doc("Renamed SDK parameters preserve their server and operation URI-template wire names.")
@service
@server(
  "{service_url}",
  "Testserver endpoint",
  {
    @doc("Set to http://localhost:3000.")
    @clientName("endpoint")
    service_url: url,
  }
)
@route("/client/naming/uri-template")
namespace Client.Naming.UriTemplate;

@scenario
@scenarioDoc("""
  Set the SDK endpoint parameter to http://localhost:3000 and call getItem with itemId="item-1" and filterBy="active" (using language-specific casing).
  The endpoint must replace the server's service_url placeholder. The operation's path and query parameters are inferred from the URI template without @path or @query decorators.
  Expect GET /client/naming/uri-template/items/item-1?filter_by=active and a 204 response. SDK renames must not change the item_id path placeholder or filter_by query key.
  """)
@get
@route("/items/{item_id}{?filter_by}")
op getItem(
  @clientName("itemId") item_id: string,
  @clientName("filterBy") filter_by?: string,
): NoContentResponse;
