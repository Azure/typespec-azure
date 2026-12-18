// Keep date-time normalization in sync with CSharpNameExtensions.cs in the C# generator.
// Ported from https://github.com/microsoft/typespec/blob/a2805b6954ef6fd6dc204bf29029a5ce85acd38c/packages/http-client-csharp/generator/Microsoft.TypeSpec.Generator/src/Shared/CSharpNameExtensions.cs
// Identifier cleanup mirrors StringExtensions.ToIdentifierName in the generator's input library:
// unlike generic Pascal/camel casing, it preserves interior capitals, which affect suffix matching.
export function getCSharpDateTimeName(name: string, useCamelCase = false): string {
  // ParameterProvider normalizes the raw input name; properties normalize after cleanup.
  return useCamelCase
    ? toIdentifierName(normalizeDateTimeSuffix(name), true)
    : normalizeDateTimeSuffix(toIdentifierName(name, false));
}

function toIdentifierName(name: string, useCamelCase: boolean): string {
  if (name.length === 0) return name;

  let identifier = "";
  let index = 0;
  if (/^\p{Nd}$/u.test(name[0])) {
    identifier = "_";
  } else {
    // Guard invalid names rather than throwing from a linter for an all-separator identifier.
    while (index < name.length && !/^[_\p{L}\p{Nl}]$/u.test(name[index])) index++;
  }

  let upperCase = false;
  let firstWordLength = 1;
  for (; index < name.length; index++) {
    let character = name[index];
    if (isWordSeparator(character)) {
      upperCase = true;
      continue;
    }

    if (identifier.length === 0 && !useCamelCase) {
      character = character.toUpperCase();
      upperCase = false;
    } else if (identifier.length < firstWordLength && useCamelCase) {
      character = character.toLowerCase();
      upperCase = false;
      if (
        index + 2 < name.length &&
        /^\p{Lu}$/u.test(name[index + 1]) &&
        (/^\p{Lu}$/u.test(name[index + 2]) || isWordSeparator(name[index + 2]))
      ) {
        firstWordLength++;
      }
      if (index + 2 === name.length && /^\p{Lu}$/u.test(name[index + 1])) {
        firstWordLength++;
      }
    }

    if (upperCase) {
      character = character.toUpperCase();
      upperCase = false;
    }
    identifier += character;
  }
  return identifier;
}

function isWordSeparator(character: string): boolean {
  return character === "_" || !/^[\p{L}\p{Nl}\p{Nd}\p{Pc}\p{Mn}\p{Mc}\p{Cf}]$/u.test(character);
}

function normalizeDateTimeSuffix(name: string): string {
  const suffixLength = getSuffixLength(name);
  if (
    suffixLength === 0 ||
    suffixLength === name.length ||
    hasExcludedComponent(name, suffixLength)
  ) {
    return name;
  }

  const prefix = toVerbForm(name.slice(0, -suffixLength));
  const onSuffix = prefix.length === 0 && /^\p{Ll}$/u.test(name[0]) ? "on" : "On";
  return prefix + onSuffix;
}

// Resolve complete prefixes before compound suffixes, preserving the generator's rule order.
const nounToVerbRules = [
  ["Change", "Changed"],
  ["Creation", "Created"],
  ["Deletion", "Deleted"],
  ["End", "Ends"],
  ["Expiration", "Expires"],
  ["Expire", "Expires"],
  ["Modification", "Modified"],
  ["Start", "Starts"],
] as const;

function toVerbForm(prefix: string): string {
  for (const [noun, verb] of nounToVerbRules) {
    if (prefix.toLowerCase() === noun.toLowerCase()) {
      return /^\p{Ll}$/u.test(prefix[0]) ? verb[0].toLowerCase() + verb.slice(1) : verb;
    }
  }

  for (const [noun, verb] of nounToVerbRules) {
    if (
      prefix.length > noun.length &&
      prefix.toLowerCase().endsWith(noun.toLowerCase()) &&
      /^\p{Lu}$/u.test(prefix[prefix.length - noun.length])
    ) {
      return prefix.slice(0, -noun.length) + verb;
    }
  }
  return prefix;
}

function hasExcludedComponent(name: string, suffixLength: number): boolean {
  const prefix = name.slice(0, -suffixLength).toLowerCase();
  const lowerName = name.toLowerCase();
  return (
    prefix === "first" ||
    prefix === "last" ||
    lowerName.startsWith("from") ||
    lowerName.startsWith("to") ||
    lowerName.endsWith("pointintime") ||
    // Both StatusTimestamp and StatusTimeStamp compare equal ignoring case.
    lowerName === "statustimestamp"
  );
}

function getSuffixLength(name: string): number {
  if (
    name.endsWith("Timestamp") ||
    name.endsWith("TimeStamp") ||
    name.toLowerCase() === "timestamp"
  ) {
    return "Timestamp".length;
  }

  if (name.length > "DateTime".length && name.endsWith("DateTime")) {
    return "DateTime".length;
  }

  if (name.length > "Time".length && name.endsWith("Time")) {
    return "Time".length;
  }

  if (name.toLowerCase() === "date" || name.endsWith("Date")) {
    return "Date".length;
  }

  if (name.length > "On".length && name.endsWith("On")) {
    return "On".length;
  }

  return name.length > "At".length && name.endsWith("At") ? "At".length : 0;
}
