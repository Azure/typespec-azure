# LRO metadata state and compatibility poller

## TypeSpec

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
using TypeSpec.Http;
using Azure.Core;
using Azure.ClientGenerator.Core;

@service
namespace MetadataService;

model Result {
  value: string;
}

model Monitor {
  status: Azure.Core.Foundations.OperationState;

  @lroOperationId
  id: string;

  @lroStatusMetadata
  @clientName("config")
  progress: int32;

  result?: Result;
}

@route("/jobs/{id}")
@get
op getStatus(@lroOperationId @path id: string): Monitor;

@route("/jobs")
@post
@pollingOperation(getStatus)
op deserializeJob(): Azure.Core.Foundations.AcceptedResponse &
  Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
```

```yaml
withRawContent: true
compatibility-lro: true
```

## Operations

```ts operations
import { MetadataServiceContext as Client } from "./index.js";
import { Monitor, monitorDeserializer, Result, resultDeserializer } from "../models/models.js";
import { getLongRunningPoller, getPathParameterFromUrl } from "../static-helpers/pollingHelpers.js";
import { expandUrlTemplate } from "../static-helpers/urlTemplate.js";
import { DeserializeJobOptionalParams, GetStatusOptionalParams } from "./options.js";
import {
  StreamableMethod,
  PathUncheckedResponse,
  createRestError,
  operationOptionsToRequestParameters,
} from "@azure-rest/core-client";
import { PollerLike, OperationState } from "@azure/core-lro";

/** The operation state for the deserializeJob operation. */
export interface DeserializeJobOperationState extends OperationState<Result> {
  /** The service-issued identifier of the long-running operation. */
  readonly operationId?: string;
  readonly configMetadata?: number;
}

export function _deserializeJobSend(
  context: Client,
  options: DeserializeJobOptionalParams = { requestOptions: {} },
): StreamableMethod {
  return context.path("/jobs").post({ ...operationOptionsToRequestParameters(options) });
}

export async function _deserializeJobDeserialize(result: PathUncheckedResponse): Promise<Result> {
  const expectedStatuses = ["202", "200", "201"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  if (result?.body?.result === undefined) {
    throw createRestError(
      `Expected a result in the response at position "result.body.result"`,
      result,
    );
  }

  return resultDeserializer(result.body.result);
}

export function _deserializeJobGetOperationMetadata(
  statusMonitorResponse: PathUncheckedResponse | undefined,
  operationLocation: string | undefined,
): { operationId?: string; configMetadata?: number } {
  const body = statusMonitorResponse?.body;
  return {
    operationId: body?.["id"] ?? getPathParameterFromUrl(operationLocation, "/jobs/{id}", "id"),
    configMetadata: body?.["progress"],
  };
}

/** Performs the deserializeJob operation. */
export function deserializeJob(
  context: Client,
  options: DeserializeJobOptionalParams = { requestOptions: {} },
): PollerLike<DeserializeJobOperationState, Result> {
  return getLongRunningPoller(context, _deserializeJobDeserialize, ["202", "200", "201"], {
    updateIntervalInMs: options?.updateIntervalInMs,
    abortSignal: options?.abortSignal,
    getInitialResponse: () => _deserializeJobSend(context, options),
    resourceLocationConfig: "operation-location",

    getOperationMetadata: _deserializeJobGetOperationMetadata,
  }) as PollerLike<DeserializeJobOperationState, Result>;
}

export function _getStatusSend(
  context: Client,
  id: string,
  options: GetStatusOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/jobs/{id}",
    {
      id: id,
    },
    {
      allowReserved: options?.requestOptions?.skipUrlEncoding,
    },
  );
  return context.path(path).get({
    ...operationOptionsToRequestParameters(options),
    headers: { accept: "application/json", ...options.requestOptions?.headers },
  });
}

export async function _getStatusDeserialize(result: PathUncheckedResponse): Promise<Monitor> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return monitorDeserializer(result.body);
}

/** Performs the getStatus operation. */
export async function getStatus(
  context: Client,
  id: string,
  options: GetStatusOptionalParams = { requestOptions: {} },
): Promise<Monitor> {
  const result = await _getStatusSend(context, id, options);
  return _getStatusDeserialize(result);
}
```

## Restore poller

```ts restorePoller
export function restorePoller<
  TResponse extends PathUncheckedResponse,
  TResult,
  TState extends OperationState<TResult> = OperationState<TResult>,
>(
  client: MetadataServiceClient,
  serializedState: string,
  sourceOperation: (...args: any[]) => PollerLike<TState, TResult>,
  options?: RestorePollerOptions<TResult>,
): PollerLike<TState, TResult> {
  const pollerConfig = deserializeState(serializedState).config;
  const { initialRequestUrl, requestMethod, metadata } = pollerConfig;
  if (!initialRequestUrl || !requestMethod) {
    throw new Error(
      `Invalid serialized state: ${serializedState} for sourceOperation ${sourceOperation?.name}`,
    );
  }
  const resourceLocationConfig = metadata?.["resourceLocationConfig"] as
    ResourceLocationConfig | undefined;
  const {
    deserializer,
    expectedStatuses = [],
    getOperationMetadata,
  } = getDeserializationHelper(initialRequestUrl, requestMethod) ?? {};
  const deserializeHelper = options?.processResponseBody ?? deserializer;
  if (!deserializeHelper) {
    throw new Error(
      `Please ensure the operation is in this client! We can't find its deserializeHelper for ${sourceOperation?.name}.`,
    );
  }
  const apiVersion = getApiVersionFromUrl(initialRequestUrl);
  return getLongRunningPoller(
    (client as any)["_client"] ?? client,
    deserializeHelper as (result: TResponse) => Promise<TResult>,
    expectedStatuses,
    {
      updateIntervalInMs: options?.updateIntervalInMs,
      abortSignal: options?.abortSignal,
      resourceLocationConfig,
      restoreFrom: serializedState,
      initialRequestUrl,
      apiVersion,
      getOperationMetadata,
    },
  ) as PollerLike<TState, TResult>;
}
```

## Classical client

```ts classicClient
import { DeserializeJobOperationState, deserializeJob, getStatus } from "./api/operations.js";
import { DeserializeJobOptionalParams, GetStatusOptionalParams } from "./api/options.js";
import { Monitor, Result } from "./models/models.js";
import { SimplePollerLike, getSimplePoller } from "./static-helpers/simplePollerHelpers.js";
import { PollerLike } from "@azure/core-lro";
import { Pipeline } from "@azure/core-rest-pipeline";

export type { MetadataServiceClientOptionalParams } from "./api/metadataServiceContext.js";

/** Client for MetadataService. */
export class MetadataServiceClient {
  private _client: MetadataServiceContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of MetadataServiceClient. */
  constructor(endpointParam: string, options: MetadataServiceClientOptionalParams = {}) {
    this._client = createMetadataService(endpointParam, options);
    this.pipeline = this._client.pipeline;
  }

  /** Performs the deserializeJob operation. */
  deserializeJob(
    options: DeserializeJobOptionalParams = { requestOptions: {} },
  ): PollerLike<DeserializeJobOperationState, Result> {
    return deserializeJob(this._client, options);
  }

  /** @deprecated use deserializeJob instead */
  async beginDeserializeJob(
    options: DeserializeJobOptionalParams = { requestOptions: {} },
  ): Promise<SimplePollerLike<DeserializeJobOperationState, Result>> {
    const poller = deserializeJob(this._client, options);
    await poller.submitted();
    return getSimplePoller(poller);
  }

  /** @deprecated use deserializeJob instead */
  async beginDeserializeJobAndWait(
    options: DeserializeJobOptionalParams = { requestOptions: {} },
  ): Promise<Result> {
    return await deserializeJob(this._client, options);
  }

  /** Performs the getStatus operation. */
  getStatus(
    id: string,
    options: GetStatusOptionalParams = { requestOptions: {} },
  ): Promise<Monitor> {
    return getStatus(this._client, id, options);
  }
}
```

# Grouped compatibility pollers retain metadata state

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
using TypeSpec.Http;
using Azure.Core;
using Azure.ClientGenerator.Core;

@service
namespace GroupedMetadata;

model Result {
  value: string;
}
model Monitor {
  status: Azure.Core.Foundations.OperationState;
  @lroStatusMetadata progress: int32;
  result?: Result;
}

@route("/jobs/status")
@get
op getStatus(): Monitor;

interface Jobs {
  @route("/jobs")
  @post
  @pollingOperation(getStatus)
  run(): Azure.Core.Foundations.AcceptedResponse &
    Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
}
```

```yaml
withRawContent: true
compatibility-lro: true
```

```ts classicOperations interface JobsOperations
/** Interface representing a Jobs operations. */
export interface JobsOperations {
  /** Performs the run operation. */
  run: (options?: JobsRunOptionalParams) => PollerLike<JobsRunOperationState, Result>;
  /** @deprecated use run instead */
  beginRun: (
    options?: JobsRunOptionalParams,
  ) => Promise<SimplePollerLike<JobsRunOperationState, Result>>;
  /** @deprecated use run instead */
  beginRunAndWait: (options?: JobsRunOptionalParams) => Promise<Result>;
}
```

# Restore helpers with duplicate names containing Deserialize

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
using TypeSpec.Http;
using Azure.Core;
using Azure.ClientGenerator.Core;

@service
namespace DuplicateMetadata;

model Result {
  value: string;
}
model Monitor {
  status: Azure.Core.Foundations.OperationState;
  @lroStatusMetadata progress: int32;
  result?: Result;
}

@route("/jobs/status")
@get
op getStatus(): Monitor;

interface First {
  @route("/first")
  @post
  @pollingOperation(getStatus)
  deserializeJob(): Azure.Core.Foundations.AcceptedResponse &
    Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
}
interface Second {
  @route("/second")
  @post
  @pollingOperation(getStatus)
  deserializeJob(): Azure.Core.Foundations.AcceptedResponse &
    Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
}
```

```yaml
withRawContent: true
hierarchy-client: true
```

```ts restorePoller deserializeMap
const deserializeMap: Record<string, DeserializationHelper> = {
  "POST /second": {
    deserializer: _deserializeJobDeserialize,
    expectedStatuses: ["202", "200", "201"],
    getOperationMetadata: _deserializeJobGetOperationMetadata,
  },
  "POST /first": {
    deserializer: _deserializeJobDeserializeFirst,
    expectedStatuses: ["202", "200", "201"],
    getOperationMetadata: _deserializeJobGetOperationMetadataFirst,
  },
};
```

# LRO without status metadata or operation ID

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
using TypeSpec.Http;
using Azure.Core;

@service
namespace PlainLroService;

model Result {
  value: string;
}

model Monitor {
  status: Azure.Core.Foundations.OperationState;
  id: string;
  progress: int32;
  result?: Result;
}

@route("/jobs/{id}")
@get
op getStatus(@path id: string): Monitor;

@route("/jobs")
@post
@pollingOperation(getStatus)
op startJob(): Azure.Core.Foundations.AcceptedResponse &
  Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
```

```yaml
withRawContent: true
```

## Operations

```ts operations
import { PlainLroServiceContext as Client } from "./index.js";
import { Monitor, monitorDeserializer, Result, resultDeserializer } from "../models/models.js";
import { getLongRunningPoller } from "../static-helpers/pollingHelpers.js";
import { expandUrlTemplate } from "../static-helpers/urlTemplate.js";
import { StartJobOptionalParams, GetStatusOptionalParams } from "./options.js";
import {
  StreamableMethod,
  PathUncheckedResponse,
  createRestError,
  operationOptionsToRequestParameters,
} from "@azure-rest/core-client";
import { PollerLike, OperationState } from "@azure/core-lro";

export function _startJobSend(
  context: Client,
  options: StartJobOptionalParams = { requestOptions: {} },
): StreamableMethod {
  return context.path("/jobs").post({ ...operationOptionsToRequestParameters(options) });
}

export async function _startJobDeserialize(result: PathUncheckedResponse): Promise<Result> {
  const expectedStatuses = ["202", "200", "201"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  if (result?.body?.result === undefined) {
    throw createRestError(
      `Expected a result in the response at position "result.body.result"`,
      result,
    );
  }

  return resultDeserializer(result.body.result);
}

/** Performs the startJob operation. */
export function startJob(
  context: Client,
  options: StartJobOptionalParams = { requestOptions: {} },
): PollerLike<OperationState<Result>, Result> {
  return getLongRunningPoller(context, _startJobDeserialize, ["202", "200", "201"], {
    updateIntervalInMs: options?.updateIntervalInMs,
    abortSignal: options?.abortSignal,
    getInitialResponse: () => _startJobSend(context, options),
    resourceLocationConfig: "operation-location",
  }) as PollerLike<OperationState<Result>, Result>;
}

export function _getStatusSend(
  context: Client,
  id: string,
  options: GetStatusOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/jobs/{id}",
    {
      id: id,
    },
    {
      allowReserved: options?.requestOptions?.skipUrlEncoding,
    },
  );
  return context.path(path).get({
    ...operationOptionsToRequestParameters(options),
    headers: { accept: "application/json", ...options.requestOptions?.headers },
  });
}

export async function _getStatusDeserialize(result: PathUncheckedResponse): Promise<Monitor> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return monitorDeserializer(result.body);
}

/** Performs the getStatus operation. */
export async function getStatus(
  context: Client,
  id: string,
  options: GetStatusOptionalParams = { requestOptions: {} },
): Promise<Monitor> {
  const result = await _getStatusSend(context, id, options);
  return _getStatusDeserialize(result);
}
```

## Restore poller

```ts restorePoller
export function restorePoller<TResponse extends PathUncheckedResponse, TResult>(
  client: PlainLroServiceClient,
  serializedState: string,
  sourceOperation: (...args: any[]) => PollerLike<OperationState<TResult>, TResult>,
  options?: RestorePollerOptions<TResult>,
): PollerLike<OperationState<TResult>, TResult> {
  const pollerConfig = deserializeState(serializedState).config;
  const { initialRequestUrl, requestMethod, metadata } = pollerConfig;
  if (!initialRequestUrl || !requestMethod) {
    throw new Error(
      `Invalid serialized state: ${serializedState} for sourceOperation ${sourceOperation?.name}`,
    );
  }
  const resourceLocationConfig = metadata?.["resourceLocationConfig"] as
    ResourceLocationConfig | undefined;
  const { deserializer, expectedStatuses = [] } =
    getDeserializationHelper(initialRequestUrl, requestMethod) ?? {};
  const deserializeHelper = options?.processResponseBody ?? deserializer;
  if (!deserializeHelper) {
    throw new Error(
      `Please ensure the operation is in this client! We can't find its deserializeHelper for ${sourceOperation?.name}.`,
    );
  }
  const apiVersion = getApiVersionFromUrl(initialRequestUrl);
  return getLongRunningPoller(
    (client as any)["_client"] ?? client,
    deserializeHelper as (result: TResponse) => Promise<TResult>,
    expectedStatuses,
    {
      updateIntervalInMs: options?.updateIntervalInMs,
      abortSignal: options?.abortSignal,
      resourceLocationConfig,
      restoreFrom: serializedState,
      initialRequestUrl,
      apiVersion,
    },
  );
}
```

## Classical client

```ts classicClient
import { startJob, getStatus } from "./api/operations.js";
import { StartJobOptionalParams, GetStatusOptionalParams } from "./api/options.js";
import { Monitor, Result } from "./models/models.js";
import { PollerLike, OperationState } from "@azure/core-lro";
import { Pipeline } from "@azure/core-rest-pipeline";

export type { PlainLroServiceClientOptionalParams } from "./api/plainLroServiceContext.js";

/** Client for PlainLroService. */
export class PlainLroServiceClient {
  private _client: PlainLroServiceContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of PlainLroServiceClient. */
  constructor(endpointParam: string, options: PlainLroServiceClientOptionalParams = {}) {
    this._client = createPlainLroService(endpointParam, options);
    this.pipeline = this._client.pipeline;
  }

  /** Performs the startJob operation. */
  startJob(
    options: StartJobOptionalParams = { requestOptions: {} },
  ): PollerLike<OperationState<Result>, Result> {
    return startJob(this._client, options);
  }

  /** Performs the getStatus operation. */
  getStatus(
    id: string,
    options: GetStatusOptionalParams = { requestOptions: {} },
  ): Promise<Monitor> {
    return getStatus(this._client, id, options);
  }
}
```

# LRO metadata extracts flattened and required fields safely

```tsp
import "@typespec/http";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
using TypeSpec.Http;
using Azure.Core;
using Azure.ClientGenerator.Core;

@service
namespace FlattenedMetadataService;

model Result {
  value: string;
}

model Item {
  name: string;
}

model Details {
  stage: string;
}

model Monitor {
  status: Azure.Core.Foundations.OperationState;

  @Azure.ClientGenerator.Core.Legacy.flattenProperty
  @lroStatusMetadata
  details: Details;

  @lroStatusMetadata
  createdAt: utcDateTime;

  @lroStatusMetadata
  items: Item[];

  result?: Result;
}

@route("/jobs/status")
@get
op getStatus(): Monitor;

@route("/jobs")
@post
@pollingOperation(getStatus)
op startJob(): Azure.Core.Foundations.AcceptedResponse &
  Azure.Core.Foundations.LongRunningStatusLocation<Monitor>;
```

```yaml
withRawContent: true
```

```ts operations function _startJobGetOperationMetadata
export function _startJobGetOperationMetadata(
  statusMonitorResponse: PathUncheckedResponse | undefined,
  operationLocation: string | undefined,
): { details?: Details; createdAt?: Date; items?: Item[] } {
  const body = statusMonitorResponse?.body;
  return {
    details: !body?.["details"] ? body?.["details"] : detailsDeserializer(body?.["details"]),
    createdAt: !body?.["createdAt"] ? body?.["createdAt"] : new Date(body?.["createdAt"]),
    items: !body?.["items"] ? body?.["items"] : itemArrayDeserializer(body?.["items"]),
  };
}
```
