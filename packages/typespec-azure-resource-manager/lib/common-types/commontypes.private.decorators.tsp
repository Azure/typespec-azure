import "../../dist/src/commontypes.private.decorators.js";

namespace Azure.ResourceManager.CommonTypes.Private;

using Reflection;

/**
 * Describes the shape of model literals accepted by the `version` parameter of
 * the `armCommonDefinition` and `armCommonParameter` decorators.
 */
alias ArmCommonTypeVersionSpec = {
  version: string | EnumMember;
  isDefault: boolean;
};

/**
 * Associates a type with a versioned ARM common-types definition reference.
 * @param definitionName The definition name; defaults to the decorated type name
 * @param version The ARM common-types version or version specification; defaults to "v3"
 * @param referenceFile The reference file; defaults to "types.json"
 */
extern dec armCommonDefinition(
  target: Model | Enum | Union,
  definitionName?: valueof string,
  version?: valueof EnumMember | ArmCommonTypeVersionSpec | string,
  referenceFile?: valueof string
);

/**
 * Associates a model property with a versioned ARM common-types parameter reference.
 * @param definitionName The parameter name; defaults to the decorated property name
 * @param version The ARM common-types version or version specification; defaults to "v3"
 * @param referenceFile The reference file; defaults to "types.json"
 */
extern dec armCommonParameter(
  target: ModelProperty,
  definitionName?: valueof string,
  version?: valueof EnumMember | ArmCommonTypeVersionSpec | string,
  referenceFile?: valueof string
);

/**
 * Marks an enum as representing the valid `common-types` versions.
 */
extern dec armCommonTypesVersions(target: Enum);

/**
 * Signifies that a property can be treated as an inline type in emitters
 */
extern dec inlineAzureType(target: ModelProperty);
