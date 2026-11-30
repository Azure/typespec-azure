# PUT/PATCH migration case evidence

These are investigation categories, not final root-cause classifications. Counts are raw diagnostics. Full messages, selected Swagger documents, receipt identities, and source locations are in [validation.json](validation.json).

All source references below use specs commit `1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea`.

## Swagger findings with proxy-declared counterparts

| Service         | Models                                                                                                                                                                                        | PUT | PATCH |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --: | ----: |
| BotService      | ConnectionSetting                                                                                                                                                                             |   0 |     1 |
| EventHubs       | ApplicationGroup, AuthorizationRule, ArmDisasterRecovery, Eventhub, ConsumerGroup, NetworkRuleSet, NetworkSecurityPerimeterConfiguration, PrivateEndpointConnection, SchemaGroup              |   1 |     9 |
| HealthcareApis  | IotFhirDestination                                                                                                                                                                            |   0 |     1 |
| MachineLearning | PrivateEndpointConnection                                                                                                                                                                     |   0 |     1 |
| Redis           | RedisPatchSchedule                                                                                                                                                                            |   0 |     1 |
| ResourceHealth  | availabilityStatus (TypeSpec AvailabilityStatus)                                                                                                                                              |   1 |     1 |
| ServiceBus      | SBAuthorizationRule, ArmDisasterRecovery, MigrationConfigProperties, NetworkRuleSet, NetworkSecurityPerimeterConfiguration, PrivateEndpointConnection, SBQueue, SBTopic, SBSubscription, Rule |   1 |    10 |
| ServiceFabric   | ApplicationTypeResource, ApplicationTypeVersionResource, ApplicationResource, ServiceResource                                                                                                 |   3 |     2 |
| Total           |                                                                                                                                                                                               |   6 |    26 |

The EventHubs and ServiceBus PUT diagnostics each concern NetworkSecurityPerimeterConfiguration. The ServiceFabric PUT diagnostics concern ApplicationTypeVersionResource, ApplicationResource, and ServiceResource.

The corresponding TypeSpec declarations use proxy models. That alone does not establish resolved kind, version-specific identity, or a Swagger false positive: six candidate warnings below also target proxy-declared models. The scope mapping remains under investigation.

Representative pinned declarations:

- [EventHubs NetworkSecurityPerimeterConfiguration](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/eventhub/resource-manager/Microsoft.EventHub/Eventhub/NetworkSecurityPerimeterConfiguration.tsp#L18-L25).
- [ServiceBus NetworkSecurityPerimeterConfiguration](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/servicebus/resource-manager/Microsoft.ServiceBus/ServiceBus/NetworkSecurityPerimeterConfiguration.tsp#L18-L25).
- [ResourceHealth AvailabilityStatus](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/resourcehealth/resource-manager/Microsoft.ResourceHealth/ResourceHealth/AvailabilityStatus.tsp#L19).

## Tracked-resource Swagger divergences

| Service/model                   | Swagger finding | Observed TypeSpec declaration                                                                                                                                                                                                                                                                                                                                                                                                                        | Status                                                               |
| ------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Attestation/AttestationProvider | Missing PATCH   | [PATCH operation](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/attestation/resource-manager/Microsoft.Attestation/Attestation/AttestationProvider.tsp#L67-L75) and [tags in patch model](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/attestation/resource-manager/Microsoft.Attestation/Attestation/models.tsp#L392-L402) | Unresolved; compare the exact Swagger operation/schema and version.  |
| PostgreSql/Server               | Missing PUT     | [PUT lifecycle declaration](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/postgresql/resource-manager/Microsoft.DBforPostgreSQL/PostgreSql/Server.tsp#L53-L62)                                                                                                                                                                                                                           | Unresolved; compare response identity and version-specific contract. |

## Proxy-model TypeSpec warnings

| Service         | Models                                                  | PATCH warnings | Affected versions                          |
| --------------- | ------------------------------------------------------- | -------------: | ------------------------------------------ |
| HealthcareApis  | DicomService, IotConnector, FhirService                 |              3 | 2025-04-01-preview                         |
| MachineLearning | PrivateEndpointConnection                               |              1 | Twelve versions, listed in validation.json |
| ServiceFabric   | ApplicationTypeResource, ApplicationTypeVersionResource |              2 | 2023-11-01-preview, 2026-03-01-preview     |

These models are declared using ProxyResource, but the candidate reports them as tracked. Classification by the resolver/rule combination needs investigation:

- [HealthcareApis DicomService](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/healthcareapis/resource-manager/Microsoft.HealthcareApis/HealthcareApis/DicomService.tsp#L18-L35).
- [MachineLearning PrivateEndpointConnection](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/machinelearningservices/resource-manager/Microsoft.MachineLearningServices/MachineLearningServices/PrivateEndpointConnection.tsp#L18-L38).
- [ServiceFabric ApplicationTypeResource](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/servicefabric/resource-manager/Microsoft.ServiceFabric/ServiceFabric/ApplicationTypeResource.tsp#L17-L39).

## Operation-resolution TypeSpec warnings

| Service/model             | Candidate warnings                                                                     | Source evidence                                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Qumulo/FileSystemResource | Missing PUT in all four service versions                                               | [createOrUpdate declaration](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/liftrqumulo/resource-manager/Qumulo.Storage/QumuloStorage/main.tsp#L73-L89)                      |
| RecoveryServices/Vault    | Missing PATCH in eleven versions                                                       | [PATCH update declaration](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/recoveryservices/resource-manager/Microsoft.RecoveryServices/RecoveryServices/Vault.tsp#L178-L190) |
| Search/SearchService      | Missing PUT and PATCH in all four versions; message names SearchServicesCreateQueryKey | [PUT and PATCH declarations](https://github.com/Azure/azure-rest-api-specs/blob/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea/specification/search/resource-manager/Microsoft.Search/Search/SearchService.tsp#L151-L194)                     |

Operation declarations contradict the missing-operation warnings, but exact resolved instance paths, resource grouping, and version/dependency availability still need investigation. Do not classify these as confirmed spec violations or established version-aware linting issues.
