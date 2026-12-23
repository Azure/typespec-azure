# hides internal operations and internal-only types from public exports while keeping internal generation

## TypeSpec

```tsp
model SharedModel {
  name: string;
}

model InternalOnlyModel {
  secret: string;
  kind: InternalOnlyEnum;
  payload: InternalOnlyUnion;
}

enum InternalOnlyEnum {
  A: "a",
  B: "b",
}

union InternalOnlyUnion {
  string,
  int32,
}

@access(Access.public)
model PublicOverrideModel {
  value: string;
}

@route("/public")
@get
op publicOp(@query name: string): SharedModel;

@route("/internal")
@get
@access(Access.internal)
op internalOp(@query name: string): InternalOnlyModel;

@route("/internal-shared")
@get
@access(Access.internal)
op internalSharedOp(@query name: string): SharedModel;

@route("/internal-public-override")
@get
@access(Access.internal)
op internalPublicOverrideOp(@query name: string): PublicOverrideModel;
```

```yaml
needTCGC: true
```

## classicClient

```ts classicClient
import { publicOp } from "./api/operations.js";
import { PublicOpOptionalParams } from "./api/options.js";
import { SharedModel } from "./models/models.js";
import { Pipeline } from "@azure/core-rest-pipeline";

export type { TestingClientOptionalParams } from "./api/testingContext.js";

/** Client for Testing. */
export class TestingClient {
  private _client: TestingContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of TestingClient. */
  constructor(endpointParam: string, options: TestingClientOptionalParams = {}) {
    this._client = createTesting(endpointParam, options);
    this.pipeline = this._client.pipeline;
  }

  /** Performs the publicOp operation. */
  publicOp(
    name: string,
    options: PublicOpOptionalParams = { requestOptions: {} },
  ): Promise<SharedModel> {
    return publicOp(this._client, name, options);
  }
}
```

## root index

```ts root index
export { TestingClient } from "./testingClient.js";
export type { SharedModel, PublicOverrideModel } from "./models/index.js";
export type { PublicOpOptionalParams, TestingClientOptionalParams } from "./api/index.js";
export { RestError, isRestError } from "@azure/core-rest-pipeline";
```

## models

```ts models
/*
 * This file contains only generated model types and their (de)serializers.
 * Disable the following rules for internal models with '_' prefix and deserializers which require 'any' for raw JSON input.
 */
/* eslint-disable @typescript-eslint/naming-convention */
/* eslint-disable @typescript-eslint/explicit-module-boundary-types */

/** model interface SharedModel */
export interface SharedModel {
  name: string;
}

export function sharedModelDeserializer(item: any): SharedModel {
  return {
    name: item["name"],
  };
}

/** model interface InternalOnlyModel */
export interface InternalOnlyModel {
  secret: string;
  kind: InternalOnlyEnum;
  payload: InternalOnlyUnion;
}

export function internalOnlyModelDeserializer(item: any): InternalOnlyModel {
  return {
    secret: item["secret"],
    kind: item["kind"],
    payload: internalOnlyUnionDeserializer(item["payload"]),
  };
}

/** Type of InternalOnlyEnum */
export type InternalOnlyEnum = "a" | "b";

/** Alias for InternalOnlyUnion */
export type InternalOnlyUnion = string | number;

export function internalOnlyUnionDeserializer(item: any): InternalOnlyUnion {
  return item;
}

/** model interface PublicOverrideModel */
export interface PublicOverrideModel {
  value: string;
}

export function publicOverrideModelDeserializer(item: any): PublicOverrideModel {
  return {
    value: item["value"],
  };
}
```

## operations

```ts operations
import { TestingContext as Client } from "./index.js";
import {
  SharedModel,
  sharedModelDeserializer,
  InternalOnlyModel,
  internalOnlyModelDeserializer,
  PublicOverrideModel,
  publicOverrideModelDeserializer,
} from "../models/models.js";
import { expandUrlTemplate } from "../static-helpers/urlTemplate.js";
import {
  InternalPublicOverrideOpOptionalParams,
  InternalSharedOpOptionalParams,
  InternalOpOptionalParams,
  PublicOpOptionalParams,
} from "./options.js";
import {
  StreamableMethod,
  PathUncheckedResponse,
  createRestError,
  operationOptionsToRequestParameters,
} from "@azure-rest/core-client";

export function _internalPublicOverrideOpSend(
  context: Client,
  name: string,
  options: InternalPublicOverrideOpOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/internal-public-override{?name}",
    {
      name: name,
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

export async function _internalPublicOverrideOpDeserialize(
  result: PathUncheckedResponse,
): Promise<PublicOverrideModel> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return publicOverrideModelDeserializer(result.body);
}

/** Performs the internalPublicOverrideOp operation. */
export async function internalPublicOverrideOp(
  context: Client,
  name: string,
  options: InternalPublicOverrideOpOptionalParams = { requestOptions: {} },
): Promise<PublicOverrideModel> {
  const result = await _internalPublicOverrideOpSend(context, name, options);
  return _internalPublicOverrideOpDeserialize(result);
}

export function _internalSharedOpSend(
  context: Client,
  name: string,
  options: InternalSharedOpOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/internal-shared{?name}",
    {
      name: name,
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

export async function _internalSharedOpDeserialize(
  result: PathUncheckedResponse,
): Promise<SharedModel> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return sharedModelDeserializer(result.body);
}

/** Performs the internalSharedOp operation. */
export async function internalSharedOp(
  context: Client,
  name: string,
  options: InternalSharedOpOptionalParams = { requestOptions: {} },
): Promise<SharedModel> {
  const result = await _internalSharedOpSend(context, name, options);
  return _internalSharedOpDeserialize(result);
}

export function _internalOpSend(
  context: Client,
  name: string,
  options: InternalOpOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/internal{?name}",
    {
      name: name,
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

export async function _internalOpDeserialize(
  result: PathUncheckedResponse,
): Promise<InternalOnlyModel> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return internalOnlyModelDeserializer(result.body);
}

/** Performs the internalOp operation. */
export async function internalOp(
  context: Client,
  name: string,
  options: InternalOpOptionalParams = { requestOptions: {} },
): Promise<InternalOnlyModel> {
  const result = await _internalOpSend(context, name, options);
  return _internalOpDeserialize(result);
}

export function _publicOpSend(
  context: Client,
  name: string,
  options: PublicOpOptionalParams = { requestOptions: {} },
): StreamableMethod {
  const path = expandUrlTemplate(
    "/public{?name}",
    {
      name: name,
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

export async function _publicOpDeserialize(result: PathUncheckedResponse): Promise<SharedModel> {
  const expectedStatuses = ["200"];
  if (!expectedStatuses.includes(result.status)) {
    throw createRestError(result);
  }

  return sharedModelDeserializer(result.body);
}

/** Performs the publicOp operation. */
export async function publicOp(
  context: Client,
  name: string,
  options: PublicOpOptionalParams = { requestOptions: {} },
): Promise<SharedModel> {
  const result = await _publicOpSend(context, name, options);
  return _publicOpDeserialize(result);
}
```

# omits all-internal operation groups and filters internal operations from mixed groups

## TypeSpec

```tsp
interface MixedGroup {
  @get @route("/mixed/public") publicItem(): void;
  @get
  @route("/mixed/internal")
  @access(Access.internal)
  internalItem(): void;
}

interface AllInternalGroup {
  @get
  @route("/internal/only")
  @access(Access.internal)
  secretOp(): void;
}

namespace ParentGroup {
  interface PublicSubGroup {
    @get @route("/parent/public") list(): void;
  }

  interface InternalSubGroup {
    @get
    @route("/parent/internal")
    @access(Access.internal)
    hidden(): void;
  }
}
```

```yaml
needTCGC: true
hierarchy-client: true
ignoreWeirdLine: false
```

## classicClient

```ts classicClient
import { MixedGroupOperations, _getMixedGroupOperations } from "./classic/mixedGroup/index.js";
import { ParentGroupOperations, _getParentGroupOperations } from "./classic/parentGroup/index.js";
import { Pipeline } from "@azure/core-rest-pipeline";

export type { TestingClientOptionalParams } from "./api/testingContext.js";

/** Client for Testing. */
export class TestingClient {
  private _client: TestingContext;
  /** The pipeline used by this client to make requests */
  public readonly pipeline: Pipeline;

  /** Creates an instance of TestingClient. */
  constructor(endpointParam: string, options: TestingClientOptionalParams = {}) {
    this._client = createTesting(endpointParam, options);
    this.pipeline = this._client.pipeline;
    this.mixedGroup = _getMixedGroupOperations(this._client);
    this.parentGroup = _getParentGroupOperations(this._client);
  }

  /** The operation groups for mixedGroup */
  public readonly mixedGroup: MixedGroupOperations;
  /** The operation groups for parentGroup */
  public readonly parentGroup: ParentGroupOperations;
}
```

## classicOperations MixedGroupOperations

```ts classicOperations interface MixedGroupOperations
/** Interface representing a MixedGroup operations. */
export interface MixedGroupOperations {
  /** Performs the publicItem operation. */
  publicItem: (options?: MixedGroupPublicItemOptionalParams) => Promise<void>;
}
```

## classicOperations ParentGroupOperations

```ts classicOperations interface ParentGroupOperations
/** Interface representing a ParentGroup operations. */
export interface ParentGroupOperations {
  /** The publicSubGroup operation group. */
  publicSubGroup: ParentGroupPublicSubGroupOperations;
}
```
