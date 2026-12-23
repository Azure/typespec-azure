using Reflection;

namespace Azure.Core {
  /**
   * Pairs named HTTP server endpoints with OAuth authentication configurations.
   *
   * Requires a `public` configuration, which is always the default regardless of declaration order. Calls `@server` for each configuration, with `public` first, and exposes the combined OR of HTTP authentication requirements. Existing AND groups and credential alternatives are preserved.
   *
   * The HTTP view exposes servers and auth alternatives independently. Azure Core metadata retains their pairing and the `public` default for SDK generation.
   *
   * Every configuration must include OAuth2, but OAuth flows, URLs, scopes, and authentication requirements may differ between configurations. Use ordinary HTTP authentication models. Do not combine this decorator with `@server` or `@useAuth` on the same namespace.
   *
   * OAuth URL metadata does not change a caller-owned credential's authority or tenant.
   *
   * Use `AzureServiceConfigurations` for standard Azure clouds (`public`, `government`, and `china`), or `Record<AzureServiceConfiguration>` when declaring custom or sovereign clouds. Use `typeref(...)` to reference authentication types and endpoint parameter models. Enable the experimental `typeref` compiler feature in the consuming project's `tspconfig.yaml`:
   *
   * ```yaml
   * kind: project
   * features:
   *   - typeref
   * ```
   *
   * @param target The namespace using these configurations.
   * @param configurations The named endpoint and authentication configurations. Use `AzureServiceConfigurations` for standard Azure clouds (`public`, `government`, and `china`), or `Record<AzureServiceConfiguration>` when declaring custom or sovereign clouds.
   * @example
   * ```typespec
   * model PublicAuth is AadOauth2Auth<
   *   ["https://api.loganalytics.io/.default"],
   *   "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
   *   "https://login.microsoftonline.com/common/oauth2/v2.0/token"
   * >;
   * model GovernmentAuth is AadOauth2Auth<
   *   ["https://api.loganalytics.us/.default"],
   *   "https://login.microsoftonline.us/common/oauth2/v2.0/authorize",
   *   "https://login.microsoftonline.us/common/oauth2/v2.0/token"
   * >;
   *
   * const Configurations: AzureServiceConfigurations = #{
   *   public: #{
   *     endpoint: "https://api.loganalytics.io",
   *     authentication: typeref(PublicAuth),
   *   },
   *   government: #{
   *     endpoint: "https://api.loganalytics.us",
   *     authentication: typeref(GovernmentAuth),
   *   },
   * };
   *
   * @service
   * @azureServiceConfigurations(Configurations)
   * namespace Logs {
   *   @get op query(): string;
   * }
   * ```
   *
   * @example Parameterized endpoint
   *
   * Declare endpoint parameters inline with `parameters: typeref({ ... })`, using the same property types and defaults as `@server`. Here, `account` is required and `region` defaults to `"westus"`.
   *
   * ```typespec
   * import "@typespec/http";
   * import "@azure-tools/typespec-azure-core";
   *
   * using TypeSpec.Http;
   * using Azure.Core;
   *
   * model ServiceAuth is AadOauth2Auth<["https://example.com/.default"]>;
   *
   * const Configurations: AzureServiceConfigurations = #{
   *   public: #{
   *     endpoint: "https://{account}.{region}.example.com",
   *     authentication: typeref(ServiceAuth),
   *     parameters: typeref({
   *       @doc("Account name.")
   *       account: string;
   *
   *       @doc("Deployment region.")
   *       region?: string = "westus";
   *     }),
   *     description: "Regional service endpoint",
   *   },
   * };
   *
   * @service
   * @azureServiceConfigurations(Configurations)
   * namespace RegionalService {
   *   @get op read(): string;
   * }
   * ```
   */
  extern dec azureServiceConfigurations(
    target: Namespace,
    configurations: valueof AzureServiceConfigurations | Record<AzureServiceConfiguration>
  );

  /**
   * Decorator that marks a Version EnumMember as a preview version.
   * This is used to indicate that the version is not yet stable and may change in future releases.

   * @param target The EnumMember that represents the preview version.
   * @example
   * ```typespec
   * @versioned(Versions)
   * @service(#{ title: "Widget Service" })
   * namespace DemoService;
   *
   * enum Versions {
   *   v1,
   *   v2,
   *   @previewVersion
   *   v3Preview
   * }
   * ```
   *
   */
  extern dec previewVersion(target: TypeSpec.Reflection.EnumMember);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies an Enum or ModelProperty as containing long-running operation
   * status.
   */
  extern dec lroStatus(entity: Enum | Union | ModelProperty);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies an EnumMember as a long-running "Succeeded" terminal state.
   */
  extern dec lroSucceeded(entity: EnumMember | UnionVariant);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies an EnumMember as a long-running "Canceled" terminal state.
   */
  extern dec lroCanceled(entity: EnumMember | UnionVariant);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies an enum member as a long-running "Failed" terminal state.
   */
  extern dec lroFailed(entity: EnumMember | UnionVariant);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies a model property of a StatusMonitor as containing the result
   * of a long-running operation that terminates successfully (Succeeded).
   */
  extern dec lroResult(entity: ModelProperty);

  /**
   * Used for custom StatusMonitor implementation.
   * Identifies a model property of a StatusMonitor as containing the result
   * of a long-running operation that terminates unsuccessfully (Failed).
   */
  extern dec lroErrorResult(entity: ModelProperty);

  /**
   * Identifies a model property as containing the location to poll for operation state.
   * @param options PollingOptions for the poller pointed to by this link.  Overrides
   * settings derived from property value it is decorating, if the value of the
   * property is ResourceLocation<Resource>
   */
  extern dec pollingLocation(entity: ModelProperty, options?: PollingOptions);

  /**
   * Identifies a ModelProperty as containing the final location for the operation result.
   * @param finalResult Sets the expected return value for the final result.  Overrides
   * any value provided in the decorated property, if the property uses ResourceLocation<Resource>.
   */
  extern dec finalLocation(entity: ModelProperty, finalResult?: Model | unknown | void);

  /**
   * Identifies an operation that is linked to the target operation.
   * @param linkedOperation The linked Operation
   * @param linkType A string indicating the role of the linked operation
   * @param parameters Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will
   * be passed to the linked operation request.
   */
  extern dec operationLink(
    entity: Operation,
    linkedOperation: Operation,
    linkType: valueof string,
    parameters?: {}
  );

  /**
   * Used to define how to call custom polling operations for long-running operations.
   *
   * @param targetParameter A reference to the polling operation parameter this parameter
   * provides a value for, or the name of that parameter. The default value is the name of
   * the decorated parameter or property.
   */
  extern dec pollingOperationParameter(
    entity: ModelProperty,
    targetParameter?: ModelProperty | string
  );

  /**
   * Identifies that an operation is a polling operation for an LRO.
   * @param linkedOperation The linked Operation
   * @param parameters Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will
   * be passed to the linked operation request.
   */
  extern dec pollingOperation(entity: Operation, linkedOperation: Operation, parameters?: {});

  /**
   * Identifies that an operation is the final operation for an LRO.
   * @param linkedOperation The linked Operation
   * @param parameters Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will
   * be passed to the linked operation request.
   */
  extern dec finalOperation(entity: Operation, linkedOperation: Operation, parameters?: {});

  /**
   * Overrides the final state value for an operation
   *
   * Header-based values require the corresponding header in an operation response.
   * Add it through the operation template's header customization parameter or the response model.
   *
   * @param finalState The desired final state value
   */
  extern dec useFinalStateVia(
    entity: Operation,
    finalState: valueof "original-uri" | "operation-location" | "location" | "azure-async-operation"
  );

  /**
   * Specifies that an array model or array-typed property should contain only unique items.
   */
  extern dec uniqueItems(entity: ModelProperty | Model);
}

namespace Azure.Core.Foundations {
  /**
   * Deletes any key properties from the model.
   */
  extern dec omitKeyProperties(entity: Model);

  /**
   * Identifies a property on a request model that serves as a linked operation parameter.
   * @param name Property name on the target
   */
  extern dec requestParameter(entity: Model, name: valueof string);

  /**
   * Identifies a property on *all* non-error response models that serve as a linked operation parameter.
   * @param name Property name on the target
   */
  extern dec responseProperty(entity: Model, name: valueof string);
}

namespace Azure.Core.Foundations.Private {
  /**
   * Provides a Model describing parameter customizations to spread into the target.
   * @param customizations Model describing the customization to spread
   */
  extern dec spreadCustomParameters(entity: Model, customizations: Model);

  /**
   * Provides a Model describing response property customizations to spread into the target.
   * @param customizations Model describing the customization to spread
   */
  extern dec spreadCustomResponseProperties(entity: Model, customizations: Model);

  /**
   * Checks the Resource parameter of an operation signature to ensure it's a valid resource type.
   * Also marks the operation as a resource operation.
   * @param resourceType The possible resource Type to validate.
   */
  extern dec ensureResourceType(entity: TypeSpec.Reflection.Operation, resourceType: unknown);

  /**
   * Checks the Resource parameter of an operation signature to ensure it's a valid resource type.
   */
  extern dec needsRoute(entity: TypeSpec.Reflection.Operation);

  /**
   * Issues a warning if an operation which derives from an operation templated marked with `@ensureVerb`
   * differs from the verb specified.
   * @param templateName: Name of the template operation.
   * @param verb The intended HTTP verb.
   */
  extern dec ensureVerb(
    entity: TypeSpec.Reflection.Operation,
    templateName: valueof string,
    verb: valueof string
  );

  /**
   * Identifies that a model should be treated as an embedding vector.
   */
  extern dec embeddingVector(entity: TypeSpec.Reflection.Model, type: TypeSpec.Reflection.Scalar);

  model ArmResourceIdentifierConfigOptions {
    allowedResources: ArmResourceIdentifierAllowedResource[];
  }

  /** Configuration for the armResourceIdentifier scalar */
  extern dec armResourceIdentifierConfig(
    target: Scalar,
    options: ArmResourceIdentifierConfigOptions
  );

  /**
   * Sets the priority order of default final-state-via options for an operation
   * @param states: list of final-state-via options in priority order
   */
  extern dec defaultFinalStateVia(
    target: TypeSpec.Reflection.Operation,
    states: valueof ("operation-location" | "location" | "azure-async-operation")[]
  );

  /**
   * Internal decorator marking a scalar as a next link that requires parameterization before use.
   *
   * You most likely don't need to use this decorator since next links that require parameterization are against
   * guidelines.
   */
  extern dec parameterizedNextLinkConfig(target: Scalar, parameters: ModelProperty[]);
}
