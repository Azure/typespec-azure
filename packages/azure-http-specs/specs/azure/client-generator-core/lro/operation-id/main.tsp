import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-client-generator-core";
import "@typespec/spector";
import "@typespec/versioning";

// cspell:ignore operationid

using Azure.ClientGenerator.Core;
using Azure.Core;
using Spector;
using TypeSpec.Http;
using TypeSpec.Versioning;

@doc("Defines a legacy service-shaped HTTP flow for testing URI-derived LRO operation identity.")
@scenarioService(
  "/azure/client-generator-core/lro/operation-id",
  {
    versioned: Versions,
  }
)
@global.Azure.ClientGenerator.Core.clientNamespace(
  "azure.clientgenerator.core.lro.operationid",
  "java"
)
@global.Azure.ClientGenerator.Core.clientNamespace(
  "specs.azure.clientgenerator.core.lro.operationid",
  "python"
)
namespace _Specs_.Azure.ClientGenerator.Core.Lro.OperationId;

enum Versions {
  v2022_12_01_preview: "2022-12-01-preview",
}

model DocumentAnalysisStatus {
  status: global.Azure.Core.Foundations.OperationState;
  result?: DocumentAnalysisResult;
}

model DocumentAnalysisResult {
  summary: string;
}

@route("/documentModels/{modelId}/analyzeResults/{resultId}")
@get
op getDocumentAnalysisStatus(
  @path modelId: string,

  @lroOperationId
  @path
  resultId: string,

  ...global.Azure.Core.Foundations.ApiVersionParameter,
): DocumentAnalysisStatus;

@scenario
@scenarioDoc("""
  Declares a legacy Document Intelligence-shaped flow for emitter tests of
  `@lroOperationId` on the status-monitor operation ID path parameter.
  
  The status-monitor body does not model the server-issued result ID. The service returns the
  complete opaque status-monitor URI, including its API-version query, and polling must continue
  with that URI. Emitter-specific client tests can separately expose `analysis-123` as operation
  identity by binding the decorated `resultId` parameter to the returned URI.
  
  Expected calls:
  - POST `/documentModels/document-1:analyze` returns 202 with
    `Operation-Location: {endpoint}/documentModels/document-1/analyzeResults/analysis-123?api-version=2022-12-01-preview`
  - GET that exact status-monitor URI returns a running status
  - GET that exact status-monitor URI returns a succeeded status with the analysis result
  """)
@route("/documentModels/{modelId}:analyze")
@post
@pollingOperation(getDocumentAnalysisStatus)
op analyze(
  @path modelId: string,
  ...global.Azure.Core.Foundations.ApiVersionParameter,
): global.Azure.Core.Foundations.AcceptedResponse &
  global.Azure.Core.Foundations.LongRunningStatusLocation<DocumentAnalysisStatus>;

model TranslationStatus {
  @lroOperationId
  id: string;

  status: global.Azure.Core.Foundations.OperationState;
  result?: TranslationResult;
}

model TranslationResult {
  translatedCharacters: int32;
}

@route("/translations/status")
@get
op getTranslationStatus(...global.Azure.Core.Foundations.ApiVersionParameter): TranslationStatus;

@scenario
@scenarioDoc("""
  Declares a status-body operation ID flow where the polling URI does not contain the identifier. After a poll response, emitters use the operation ID property's segments to read `id` from `TranslationStatus` and expose `translation-123` on the SDK operation or poller. Before that response the ID is unavailable. It is not a request parameter and must not be used to construct the polling URL; polling continues with the complete `Operation-Location` URI. The scenario supplies the HTTP flow; emitter tests must verify their public operation-ID accessor.
  
  Expected calls:
  - POST `/translations:start` returns 202 with
    `Operation-Location: {endpoint}/translations/status?api-version=2022-12-01-preview`
  - GET that exact status-monitor URI returns a running status with `id: translation-123`
  - GET that exact status-monitor URI returns a succeeded status with the same ID and result
  """)
@route("/translations:start")
@post
@pollingOperation(getTranslationStatus)
op startTranslation(
  ...global.Azure.Core.Foundations.ApiVersionParameter,
): global.Azure.Core.Foundations.AcceptedResponse &
  global.Azure.Core.Foundations.LongRunningStatusLocation<TranslationStatus>;

model TranslationWithPathStatus {
  @lroOperationId
  id: string;

  status: global.Azure.Core.Foundations.OperationState;
  result?: TranslationResult;
}

@route("/translations/operations/{operationId}")
@get
op getTranslationWithPathStatus(
  @lroOperationId
  @path
  operationId: string,

  ...global.Azure.Core.Foundations.ApiVersionParameter,
): TranslationWithPathStatus;

@scenario
@scenarioDoc("""
  Declares a Translation-shaped fallback flow with operation identity in both the Operation-Location path and the status-monitor body. Emitters can expose `translation-456` from the polling URI before the first poll, then use the body's `id` once a status response is available. The ID is SDK operation or poller state, not a replacement for the complete polling URI.
  
  Expected calls:
  - POST `/translations:start-with-path` returns 202 with
    `Operation-Location: {endpoint}/translations/operations/translation-456?api-version=2022-12-01-preview`
  - GET that exact status-monitor URI returns a running status with `id: translation-456`
  - GET that exact status-monitor URI returns a succeeded status with the same ID and result
  """)
@route("/translations:start-with-path")
@post
@pollingOperation(getTranslationWithPathStatus)
op startTranslationWithPath(
  ...global.Azure.Core.Foundations.ApiVersionParameter,
): global.Azure.Core.Foundations.AcceptedResponse &
  global.Azure.Core.Foundations.LongRunningStatusLocation<TranslationWithPathStatus>;

model EncodedTranslationStatus {
  @lroOperationId
  @encodedName("application/json", "operation_id")
  operationId: string;

  status: global.Azure.Core.Foundations.OperationState;
  result?: TranslationResult;
}

model EncodedTranslationAccepted {
  @pollingLocation
  @encodedName("application/json", "polling_url")
  pollingUrl: global.TypeSpec.Rest.ResourceLocation<EncodedTranslationStatus>;
}

@route("/translations/encoded/status")
@get
op getEncodedTranslationStatus(
  ...global.Azure.Core.Foundations.ApiVersionParameter,
): EncodedTranslationStatus;

@scenario
@scenarioDoc("""
  Poll using a URL supplied in a JSON body rather than an Operation-Location header.
  Both the polling link and status-body operation ID have encoded JSON names distinct from
  their SDK names. Read the wire properties `polling_url` and `operation_id`, not `pollingUrl`
  or `operationId`. The operation ID is not a request parameter or a polling URL.
  Expected calls:
  - POST `/translations:start-encoded?api-version=2022-12-01-preview` returns 202 with JSON
    `{"polling_url":"{endpoint}/translations/encoded/status?api-version=2022-12-01-preview"}`
  - GET that exact URL returns 200 with `{"operation_id":"translation-789","status":"Running"}`
  - GET that exact URL returns 200 with
    `{"operation_id":"translation-789","status":"Succeeded","result":{"translatedCharacters":42}}`
  Emitter tests verify that the poller exposes `translation-789` as its operation ID.
  """)
@route("/translations:start-encoded")
@post
@pollingOperation(getEncodedTranslationStatus)
op startEncodedTranslation(
  ...global.Azure.Core.Foundations.ApiVersionParameter,
): global.Azure.Core.Foundations.AcceptedResponse<EncodedTranslationAccepted>;
