import "@azure-tools/typespec-client-generator-core";
import "./main.tsp";

using Azure.ClientGenerator.Core;

// Reuse both cloud configuration HTTP flows; audience naming never changes token scopes or URLs.
@@clientServiceAudience(
  _Specs_.Azure.Core.Authentication.Configurations,
  #{ name: "LogAnalyticsAudience" }
);
@@clientServiceAudience(
  _Specs_.Azure.Core.Authentication.Configurations,
  #{ members: #{ government: "AzureUsGovernment" } },
  "java"
);
@@clientServiceAudience(
  _Specs_.Azure.Core.Authentication.Configurations,
  #{ name: "LogAnalyticsClientAudience" },
  #{ scope: "csharp" }
);
@@clientServiceAudience(
  _Specs_.Azure.Core.Authentication.Configurations,
  #{ name: exact("KnownLogAnalyticsAudience"), members: #{ public: exact("AZURE_PUBLIC") } },
  "javascript"
);
