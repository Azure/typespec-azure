import type { SdkContext as TCGCSdkContext } from "@azure-tools/typespec-client-generator-core";
import type { ModelProperty, Namespace } from "@typespec/compiler";

import { type ClientOptions, SchemaContext } from "../interfaces.js";
import { KnownMediaType } from "./media-types.js";

export interface SdkContext extends TCGCSdkContext {
  emitterOptions?: ClientOptions;
  generationPathDetail?: GenerationDirDetail;
  hasApiVersionInClient?: boolean;
  allServiceNamespaces?: Namespace[];
  commonServiceNamespace?: string[];
}

export interface GenerationDirDetail {
  rootDir: string;
  sourcesDir: string;
  metadataDir: string;
}

export interface GetSchemaOptions {
  // usage is used to determine the type name of the schema
  usage?: SchemaContext[];
  // default to false
  // when it is true and we would only generate a reference and not cover too many details
  needRef?: boolean;
  // relevant property which the type belongs to
  relevantProperty?: ModelProperty;
  // content types which would impact the schema
  mediaTypes?: KnownMediaType[];
  // if this type is taken as request body
  isRequestBody?: boolean;
  // if the parent type is taken as request body
  isParentRequestBody?: boolean;
}
