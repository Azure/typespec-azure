using Reflection;

namespace Azure.ResourceManager.Legacy;

/**
 * Route options for an operation
 */
model ArmOperationOptions {
  /** Should a static route be used */
  useStaticRoute?: boolean;

  /** The status route for operations to use */
  route?: string;
}

/** Options for overriding ARM resource operation metadata. */
model NonStandardResourceOperationOptions {
  /** The ARM operation type. */
  operationType:
    | "read"
    | "createOrUpdate"
    | "update"
    | "delete"
    | "list"
    | "action"
    | "checkExistence";

  /** Optional resource name override. */
  resourceName?: string;

  /**
   * Whether to append the operation name as the action segment when no segment is defined.
   * Defaults to `false`.
   */
  appendActionSegment?: boolean = false;
}

/**
 * Overrides the ARM resource metadata associated with an operation.
 * @param target The operation to associate with the resource.
 * @param resourceType The associated resource model.
 * @param options ARM resource operation metadata.
 */
extern dec nonStandardResourceOperation(
  target: Operation,
  resourceType: Model,
  options: valueof NonStandardResourceOperationOptions
);

/** Options for customizing the behavior of a custom azure resource */
model CustomResourceOptions {
  /** Should the resource be marked as an Azure resource */
  isAzureResource?: boolean;
}

/**
 * This decorator is used on resources that do not satisfy the definition of a resource
 * but need to be identified as such.
 * @param options Options for customizing the behavior of the resource
 */
extern dec customAzureResource(target: Model, options?: valueof CustomResourceOptions);

/** Options for customizing the behavior of a non-standard resource */
model NonStandardResourceOptions {
  /** Should the resource be marked with `x-ms-azure-resource` in OpenAPI. Default false. */
  isAzureResource?: boolean;
}

/**
 * Registers a model as an Azure Resource Manager resource without requiring the model to follow
 * the standard resource shape. The model's properties, the visibility of its `name` property
 * and its emitted schema are left unchanged.
 *
 * ARM operation templates can use a decorated model without requiring it to extend a
 * standard resource model. Other template requirements still apply.
 *
 * This decorator should only be used to describe existing stable APIs whose resource models
 * cannot be expressed using the standard resource templates without a breaking change.
 * New resources should use `TrackedResource`, `ProxyResource` or `ExtensionResource`.
 *
 * If the model has a `name` property with `@key` and `@segment` decorators, those are used as the
 * resource name parameter and resource type segment. Otherwise, this information comes from the
 * resource operations associated with the model.
 * @param target The model to register as a resource
 * @param options Options for customizing the behavior of the resource
 *
 * @example
 * ```typespec
 * @Azure.ResourceManager.Legacy.nonStandardResource(#{ isAzureResource: true })
 * model Widget {
 *   @key("widgetName")
 *   @segment("widgets")
 *   @path
 *   name: string;
 *
 *   properties?: WidgetProperties;
 * }
 * ```
 */
extern dec nonStandardResource(target: Model, options?: valueof NonStandardResourceOptions);

/**
 * Specify an external reference that should be used when emitting this type.
 * @param jsonRef - External reference(e.g. "../../common.json#/definitions/Foo")
 */
extern dec externalTypeRef(entity: Model | ModelProperty, jsonRef: valueof string);

/**
 * Signifies that an operation is an Azure Resource Manager operation
 * and optionally associates the operation with a route template.
 * @param target The operation to associate the model with
 * @param route Optional route to associate with the operation
 */
extern dec armOperationRoute(target: Operation, route?: valueof ArmOperationOptions);

/**
 * Signifies that a Resource is represented using a library type in generated SDKs.
 * @param target The model to that is an external resource
 */
extern dec armExternalType(target: Model);

/**
 * Renames a path parameter in an Azure Resource Manager operation.
 * @param target The operation or interface to modify
 * @param sourceParameterName The name of the parameter to rename
 * @param targetParameterName The new name for the parameter
 */
extern dec renamePathParameter(
  target: Operation,
  sourceParameterName: valueof string,
  targetParameterName: valueof string
);

/**
 * Options for defining a feature and the associated file
 */
model ArmFeatureOptions {
  /** The feature name */
  featureName: string;

  /** The associated file name for the features */
  fileName: string;

  /** The feature description in Swagger */
  description: string;

  /** The feature title in Swagger */
  title?: string;

  /** The feature terms of service in Swagger */
  termsOfService?: string;
}

/**
 * Decorator to define a set of features
 * @param target The service namespace
 * @param features The enum that contains the features
 */
extern dec features(target: Namespace, features: Enum);

/**
 * Decorator to define options for a specific feature
 * @param target The enum member that represents the feature
 * @param options The options for the feature
 */
extern dec featureOptions(target: EnumMember, options: valueof ArmFeatureOptions);

/**
 * Decorator to associate a feature with a model, interface, or namespace
 * @param target The target to associate the feature with
 * @param featureName The feature to associate with the target
 */
extern dec feature(target: Model | Operation | Interface | Namespace, featureName: EnumMember);
