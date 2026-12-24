# fixed cloud endpoints with paired OAuth2 scopes

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
using TypeSpec.Http;
using Azure.Core;

@service(#{ title: "Configurations" })
@azureServiceConfigurations(#{
  government: #{
    endpoint: "https://api.loganalytics.us/v1",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token",
          scopes: ["https://api.loganalytics.us/.default"],
        }
      ]>
    ),
  },
  public: #{
    endpoint: "https://api.loganalytics.io/v1",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
          scopes: ["https://api.loganalytics.io/.default"],
        }
      ]>
    ),
  },
})
namespace Configurations;

@route("/query")
@get
op query(): void;
```

```yaml
withRawContent: true
```

## clientContext

```ts clientContext
import { logger } from "../logger.js";
import { Client, ClientOptions, getClient } from "@azure-rest/core-client";
import { TokenCredential } from "@azure/core-auth";

/** The client context for Configurations. */
export interface ConfigurationsContext extends Client {}

/** Known Microsoft Entra audiences for {@link ConfigurationsClient}. */
export enum KnownConfigurationsAudience {
  AzurePublicCloud = "https://api.loganalytics.io",
  AzureGovernment = "https://api.loganalytics.us",
}

/** Optional parameters for the client. */
export interface ConfigurationsClientOptionalParams extends ClientOptions {
  /** The Microsoft Entra audience to use for authentication. {@link KnownConfigurationsAudience} can be used interchangeably with audience. */
  audience?: string;
}

function resolveAudienceScope(audience: string): string {
  if (audience.endsWith("/.default")) {
    return audience;
  }

  let end = audience.length;
  while (end > 0 && audience.charCodeAt(end - 1) === 47) {
    end--;
  }

  return `${audience.slice(0, end)}/.default`;
}

/** Creates a Configurations client context. */
export function createConfigurations(
  credential: TokenCredential,
  options: ConfigurationsClientOptionalParams = {},
): ConfigurationsContext {
  const endpointUrl = options.endpoint ?? "https://api.loganalytics.io/v1";
  const {
    apiVersion: _,
    audience: _audience,
    ...updatedOptions
  } = {
    ...options,
    loggingOptions: {
      ...options.loggingOptions,
      logger: options.loggingOptions?.logger ?? logger.info,
    },
    credentials: {
      scopes:
        options.credentials?.scopes ??
        (options.audience
          ? [resolveAudienceScope(options.audience)]
          : ["https://api.loganalytics.io/.default"]),
    },
  };
  const clientContext = getClient(endpointUrl, credential, updatedOptions);

  if (options.apiVersion) {
    logger.warning(
      "This client does not support client api-version, please change it at the operation level",
    );
  }
  return clientContext;
}
```

## classicClient

```ts classicClient
import { query } from "./api/operations.js";
import { QueryOptionalParams } from "./api/options.js";
import { TokenCredential } from "@azure/core-auth";
import { Pipeline } from "@azure/core-rest-pipeline";

export { KnownConfigurationsAudience } from "./api/configurationsContext.js";
export type { ConfigurationsClientOptionalParams } from "./api/configurationsContext.js";

/** Client for Configurations. */
export class ConfigurationsClient {
  private _client: ConfigurationsContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of ConfigurationsClient. */
  constructor(credential: TokenCredential, options: ConfigurationsClientOptionalParams = {}) {
    this._client = createConfigurations(credential, options);
    this.pipeline = this._client.pipeline;
  }

  /** Performs the query operation. */
  query(options: QueryOptionalParams = { requestOptions: {} }): Promise<void> {
    return query(this._client, options);
  }
}
```

## root index

```ts root index
export { ConfigurationsClient, KnownConfigurationsAudience } from "./configurationsClient.js";
export type { ConfigurationsClientOptionalParams, QueryOptionalParams } from "./api/index.js";
export { RestError, isRestError } from "@azure/core-rest-pipeline";
```

# caller-supplied endpoint with ApiKeyAuth and OAuth2Auth

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
using TypeSpec.Http;
using Azure.Core;

@service(#{ title: "Search" })
@azureServiceConfigurations(#{
  public: #{
    endpoint: "{endpoint}",
    parameters: typeref({
      endpoint: url,
    }),
    authentication: typeref(

        | ApiKeyAuth<ApiKeyLocation.header, "api-key">
        | OAuth2Auth<[
            {
              type: OAuth2FlowType.implicit,
              authorizationUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
              scopes: ["https://search.azure.com/.default"],
            }
          ]>
    ),
  },
  government: #{
    endpoint: "{endpoint}",
    parameters: typeref({
      endpoint: url,
    }),
    authentication: typeref(

        | ApiKeyAuth<ApiKeyLocation.header, "api-key">
        | OAuth2Auth<[
            {
              type: OAuth2FlowType.implicit,
              authorizationUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/authorize",
              scopes: ["https://search.azure.us/.default"],
            }
          ]>
    ),
  },
})
namespace Search;

@route("/docs")
@get
op listDocs(): void;
```

```yaml
withRawContent: true
```

## clientContext

```ts clientContext
import { logger } from "../logger.js";
import { Client, ClientOptions, getClient } from "@azure-rest/core-client";
import { KeyCredential, TokenCredential } from "@azure/core-auth";

/** The client context for Search. */
export interface SearchContext extends Client {}

/** Known Microsoft Entra audiences for {@link SearchClient}. */
export enum KnownSearchAudience {
  AzurePublicCloud = "https://search.azure.com",
  AzureGovernment = "https://search.azure.us",
}

/** Optional parameters for the client. */
export interface SearchClientOptionalParams extends ClientOptions {
  /** The Microsoft Entra audience to use for authentication. {@link KnownSearchAudience} can be used interchangeably with audience. */
  audience?: string;
}

function resolveAudienceScope(audience: string): string {
  if (audience.endsWith("/.default")) {
    return audience;
  }

  let end = audience.length;
  while (end > 0 && audience.charCodeAt(end - 1) === 47) {
    end--;
  }

  return `${audience.slice(0, end)}/.default`;
}

/** Creates a Search client context. */
export function createSearch(
  endpointParam: string,
  credential: KeyCredential | TokenCredential,
  options: SearchClientOptionalParams = {},
): SearchContext {
  const endpointUrl = options.endpoint ?? `${endpointParam}`;
  const {
    apiVersion: _,
    audience: _audience,
    ...updatedOptions
  } = {
    ...options,
    loggingOptions: {
      ...options.loggingOptions,
      logger: options.loggingOptions?.logger ?? logger.info,
    },
    credentials: {
      scopes:
        options.credentials?.scopes ??
        (options.audience
          ? [resolveAudienceScope(options.audience)]
          : ["https://search.azure.com/.default"]),
      apiKeyHeaderName: options.credentials?.apiKeyHeaderName ?? "api-key",
    },
  };
  const clientContext = getClient(endpointUrl, credential, updatedOptions);

  if (options.apiVersion) {
    logger.warning(
      "This client does not support client api-version, please change it at the operation level",
    );
  }
  return clientContext;
}
```

# clientServiceAudience overrides with exact names

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
using TypeSpec.Http;
using Azure.Core;
using Azure.ClientGenerator.Core;

@service(#{ title: "Logs" })
@azureServiceConfigurations(#{
  public: #{
    endpoint: "https://api.loganalytics.io/v1",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
          scopes: ["https://api.loganalytics.io/.default"],
        }
      ]>
    ),
  },
  government: #{
    endpoint: "https://api.loganalytics.us/v1",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token",
          scopes: ["https://api.loganalytics.us/.default"],
        }
      ]>
    ),
  },
})
@clientServiceAudience(#{
  name: exact("LogsServiceAudience"),
  members: #{ public: exact("AZURE_PUBLIC"), government: "AzureUsGovernment" },
})
namespace Logs;

@route("/query")
@get
op query(): void;
```

```yaml
withRawContent: true
```

## clientContext

```ts clientContext
import { logger } from "../logger.js";
import { Client, ClientOptions, getClient } from "@azure-rest/core-client";
import { TokenCredential } from "@azure/core-auth";

/** The client context for Logs. */
export interface LogsContext extends Client {}

/** Known Microsoft Entra audiences for {@link LogsClient}. */
export enum LogsServiceAudience {
  AZURE_PUBLIC = "https://api.loganalytics.io",
  AzureUsGovernment = "https://api.loganalytics.us",
}

/** Optional parameters for the client. */
export interface LogsClientOptionalParams extends ClientOptions {
  /** The Microsoft Entra audience to use for authentication. {@link LogsServiceAudience} can be used interchangeably with audience. */
  audience?: string;
}

function resolveAudienceScope(audience: string): string {
  if (audience.endsWith("/.default")) {
    return audience;
  }

  let end = audience.length;
  while (end > 0 && audience.charCodeAt(end - 1) === 47) {
    end--;
  }

  return `${audience.slice(0, end)}/.default`;
}

/** Creates a Logs client context. */
export function createLogs(
  credential: TokenCredential,
  options: LogsClientOptionalParams = {},
): LogsContext {
  const endpointUrl = options.endpoint ?? "https://api.loganalytics.io/v1";
  const {
    apiVersion: _,
    audience: _audience,
    ...updatedOptions
  } = {
    ...options,
    loggingOptions: {
      ...options.loggingOptions,
      logger: options.loggingOptions?.logger ?? logger.info,
    },
    credentials: {
      scopes:
        options.credentials?.scopes ??
        (options.audience
          ? [resolveAudienceScope(options.audience)]
          : ["https://api.loganalytics.io/.default"]),
    },
  };
  const clientContext = getClient(endpointUrl, credential, updatedOptions);

  if (options.apiVersion) {
    logger.warning(
      "This client does not support client api-version, please change it at the operation level",
    );
  }
  return clientContext;
}
```

## classicClient

```ts classicClient
import { query } from "./api/operations.js";
import { QueryOptionalParams } from "./api/options.js";
import { TokenCredential } from "@azure/core-auth";
import { Pipeline } from "@azure/core-rest-pipeline";

export { LogsServiceAudience } from "./api/logsContext.js";
export type { LogsClientOptionalParams } from "./api/logsContext.js";

/** Client for Logs. */
export class LogsClient {
  private _client: LogsContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of LogsClient. */
  constructor(credential: TokenCredential, options: LogsClientOptionalParams = {}) {
    this._client = createLogs(credential, options);
    this.pipeline = this._client.pipeline;
  }

  /** Performs the query operation. */
  query(options: QueryOptionalParams = { requestOptions: {} }): Promise<void> {
    return query(this._client, options);
  }
}
```

## root index

```ts root index
export { LogsClient, LogsServiceAudience } from "./logsClient.js";
export type { LogsClientOptionalParams, QueryOptionalParams } from "./api/index.js";
export { RestError, isRestError } from "@azure/core-rest-pipeline";
```

# single configuration preserves unchanged output

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
using TypeSpec.Http;
using Azure.Core;

@service(#{ title: "SingleConfig" })
@azureServiceConfigurations(#{
  public: #{
    endpoint: "https://api.example.com",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
          scopes: ["https://api.example.com/.default"],
        }
      ]>
    ),
  },
})
namespace SingleConfig;

@route("/ping")
@get
op ping(): void;
```

```yaml
withRawContent: true
```

## clientContext

```ts clientContext
import { logger } from "../logger.js";
import { Client, ClientOptions, getClient } from "@azure-rest/core-client";
import { TokenCredential } from "@azure/core-auth";

/** The client context for SingleConfig. */
export interface SingleConfigContext extends Client {}

/** Optional parameters for the client. */
export interface SingleConfigClientOptionalParams extends ClientOptions {}

/** Creates a SingleConfig client context. */
export function createSingleConfig(
  credential: TokenCredential,
  options: SingleConfigClientOptionalParams = {},
): SingleConfigContext {
  const endpointUrl = options.endpoint ?? "https://api.example.com";
  const { apiVersion: _, ...updatedOptions } = {
    ...options,
    loggingOptions: {
      ...options.loggingOptions,
      logger: options.loggingOptions?.logger ?? logger.info,
    },
    credentials: { scopes: options.credentials?.scopes ?? ["https://api.example.com/.default"] },
  };
  const clientContext = getClient(endpointUrl, credential, updatedOptions);

  if (options.apiVersion) {
    logger.warning(
      "This client does not support client api-version, please change it at the operation level",
    );
  }
  return clientContext;
}
```

## root index

```ts root index
export { SingleConfigClient } from "./singleConfigClient.js";
export type { PingOptionalParams, SingleConfigClientOptionalParams } from "./api/index.js";
export { RestError, isRestError } from "@azure/core-rest-pipeline";
```

# multi-scope OAuth2 omits audience enum and option

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
using TypeSpec.Http;
using Azure.Core;

@service(#{ title: "MultiScope" })
@azureServiceConfigurations(#{
  public: #{
    endpoint: "https://api.example.com",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
          scopes: ["https://api.example.com/read", "https://api.example.com/write"],
        }
      ]>
    ),
  },
  government: #{
    endpoint: "https://api.example.us",
    authentication: typeref(
      OAuth2Auth<[
        {
          type: OAuth2FlowType.clientCredentials,
          tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token",
          scopes: ["https://api.example.us/read", "https://api.example.us/write"],
        }
      ]>
    ),
  },
})
namespace MultiScope;

@route("/items")
@get
op listItems(): void;
```

```yaml
withRawContent: true
```

## clientContext

```ts clientContext
import { logger } from "../logger.js";
import { Client, ClientOptions, getClient } from "@azure-rest/core-client";
import { TokenCredential } from "@azure/core-auth";

/** The client context for MultiScope. */
export interface MultiScopeContext extends Client {}

/** Optional parameters for the client. */
export interface MultiScopeClientOptionalParams extends ClientOptions {}

/** Creates a MultiScope client context. */
export function createMultiScope(
  credential: TokenCredential,
  options: MultiScopeClientOptionalParams = {},
): MultiScopeContext {
  const endpointUrl = options.endpoint ?? "https://api.example.com";
  const { apiVersion: _, ...updatedOptions } = {
    ...options,
    loggingOptions: {
      ...options.loggingOptions,
      logger: options.loggingOptions?.logger ?? logger.info,
    },
    credentials: {
      scopes: options.credentials?.scopes ?? [
        "https://api.example.com/read",
        "https://api.example.com/write",
      ],
    },
  };
  const clientContext = getClient(endpointUrl, credential, updatedOptions);

  if (options.apiVersion) {
    logger.warning(
      "This client does not support client api-version, please change it at the operation level",
    );
  }
  return clientContext;
}
```
