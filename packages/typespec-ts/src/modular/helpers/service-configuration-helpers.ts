import type {
  SdkClientType,
  SdkEnumType,
  SdkServiceOperation,
} from "@azure-tools/typespec-client-generator-core";
import { NoTarget } from "@typespec/compiler";
import type { Project, SourceFile } from "ts-morph";
import {
  isSupportedKeyCredential,
  isSupportedTokenCredential,
} from "../../utils/credential-utils.js";
import type { SdkContext } from "../../utils/interfaces.js";
import {
  formatPropertyName,
  NameType,
  normalizeName,
  normalizeSdkName,
  pascalCase,
  reportInvalidExactName,
} from "../../utils/name-utils.js";

export interface ResolvedAudienceMember {
  memberName: string;
  value: string;
  doc?: string;
}

export interface ResolvedServiceConfigurations {
  defaultConfiguration: string;
  defaultEndpointUrl?: string;
  hasOAuth2: boolean;
  defaultOAuth2Scopes: string[];
  defaultApiKeyHeaderName?: string;
  defaultCustomHttpAuthHeaderName?: string;
  defaultCustomHttpAuthSharedKeyPrefix?: string;
  audienceEnum?: SdkEnumType;
  knownAudienceEnumName?: string;
  audienceMembers: ResolvedAudienceMember[];
  hasCredentials: boolean;
  hasAudienceSupport: boolean;
}

interface EmittedAudienceEnumRecord {
  name: string;
  sourceFile: SourceFile;
}

const emittedAudienceEnums = new WeakMap<Project, Map<SdkEnumType, EmittedAudienceEnumRecord>>();

export function getClientServiceConfigurations(
  client: SdkClientType<SdkServiceOperation>,
  dpgContext?: SdkContext,
): ResolvedServiceConfigurations | undefined {
  const catalog = client.clientInitialization.serviceConfigurations;
  if (!catalog || catalog.configurations.length < 2) {
    return undefined;
  }

  const defaultCfg =
    catalog.configurations.find((c) => c.name === catalog.defaultConfiguration) ??
    catalog.configurations[0]!;

  let hasOAuth2 = false;
  const scopeSet = new Set<string>();
  let defaultApiKeyHeaderName: string | undefined;
  let defaultCustomHttpAuthHeaderName: string | undefined;
  let defaultCustomHttpAuthSharedKeyPrefix: string | undefined;

  for (const option of defaultCfg.authentication.options) {
    for (const scheme of option.schemes) {
      if (isSupportedTokenCredential(scheme) && scheme.type === "oauth2") {
        hasOAuth2 = true;
        for (const flow of scheme.flows) {
          if (!flow.scopes) {
            continue;
          }
          if (
            flow.scopes.length === 1 &&
            flow.scopes[0]?.value.toLowerCase() === "user_impersonation"
          ) {
            continue;
          }
          for (const scope of flow.scopes) {
            scopeSet.add(scope.value);
          }
        }
      } else if (isSupportedKeyCredential(scheme)) {
        if (scheme.type === "apiKey" && scheme.in === "header") {
          defaultApiKeyHeaderName = scheme.name;
        } else if (scheme.type === "http") {
          defaultCustomHttpAuthHeaderName = "Authorization";
          defaultCustomHttpAuthSharedKeyPrefix = ["basic", "bearer"].includes(
            scheme.scheme.toLowerCase(),
          )
            ? pascalCase(scheme.scheme)
            : scheme.scheme;
        }
      }
    }
  }

  const defaultOAuth2Scopes = [...scopeSet];
  const defaultEndpointUrl =
    defaultCfg.endpoint.templateArguments.length === 0 ? defaultCfg.endpoint.serverUrl : undefined;

  const audienceEnum =
    catalog.audience && catalog.audience.values.length > 0 ? catalog.audience : undefined;
  const knownAudienceEnumName = audienceEnum
    ? resolveAudienceEnumName(audienceEnum, dpgContext)
    : undefined;
  const audienceMembers = audienceEnum ? resolveAudienceMembers(audienceEnum) : [];

  const hasCustomHttpAuth = Boolean(
    defaultCustomHttpAuthHeaderName && defaultCustomHttpAuthSharedKeyPrefix,
  );
  const hasCredentials = hasOAuth2 || Boolean(defaultApiKeyHeaderName) || hasCustomHttpAuth;

  return {
    defaultConfiguration: catalog.defaultConfiguration,
    defaultEndpointUrl,
    hasOAuth2,
    defaultOAuth2Scopes,
    defaultApiKeyHeaderName,
    defaultCustomHttpAuthHeaderName,
    defaultCustomHttpAuthSharedKeyPrefix,
    audienceEnum,
    knownAudienceEnumName,
    audienceMembers,
    hasCredentials,
    hasAudienceSupport: Boolean(audienceEnum),
  };
}

function resolveAudienceEnumName(audienceEnum: SdkEnumType, dpgContext?: SdkContext): string {
  if (dpgContext) {
    reportInvalidExactName(
      dpgContext.program,
      audienceEnum,
      NameType.Interface,
      audienceEnum.kind,
      audienceEnum.__raw ?? NoTarget,
    );
  }
  if (audienceEnum.isExactName) {
    return audienceEnum.name;
  }
  const normalized = normalizeName(audienceEnum.name, NameType.Interface, true);
  return normalized.startsWith("Known") ? normalized : `Known${normalized}`;
}

function resolveAudienceMembers(audienceEnum: SdkEnumType): ResolvedAudienceMember[] {
  const usedMemberNames = new Set<string>();
  return audienceEnum.values.map((member) => {
    const baseMemberName = member.isExactName
      ? formatPropertyName(member.name)
      : normalizeSdkName(member, NameType.EnumMemberName, { shouldGuard: true });
    let memberName = baseMemberName;
    if (!member.isExactName) {
      let suffix = 2;
      while (usedMemberNames.has(memberName)) {
        memberName = `${baseMemberName}${suffix}`;
        suffix++;
      }
    }
    usedMemberNames.add(memberName);
    return {
      memberName,
      value: String(member.value),
      ...(member.doc ? { doc: member.doc } : {}),
    };
  });
}

export function emitOrReuseServiceAudienceEnum(
  project: Project,
  clientContextFile: SourceFile,
  serviceConfigs: ResolvedServiceConfigurations,
  classicalClientName: string,
): void {
  if (!serviceConfigs.audienceEnum || !serviceConfigs.knownAudienceEnumName) {
    return;
  }
  let projectMap = emittedAudienceEnums.get(project);
  if (!projectMap) {
    projectMap = new Map();
    emittedAudienceEnums.set(project, projectMap);
  }
  const existing = projectMap.get(serviceConfigs.audienceEnum);
  if (existing) {
    if (existing.sourceFile !== clientContextFile) {
      const relativeSpecifier = `${clientContextFile.getRelativePathAsModuleSpecifierTo(existing.sourceFile)}.js`;
      clientContextFile.addExportDeclaration({
        namedExports: [existing.name],
        moduleSpecifier: relativeSpecifier,
      });
    }
    return;
  }
  clientContextFile.addEnum({
    isExported: true,
    name: serviceConfigs.knownAudienceEnumName,
    docs: [
      serviceConfigs.audienceEnum.doc?.trim() ||
        `Known Microsoft Entra audiences for {@link ${classicalClientName}}.`,
    ],
    members: serviceConfigs.audienceMembers.map((member) => ({
      name: member.memberName,
      value: member.value,
      ...(member.doc ? { docs: [member.doc] } : {}),
    })),
  });
  projectMap.set(serviceConfigs.audienceEnum, {
    name: serviceConfigs.knownAudienceEnumName,
    sourceFile: clientContextFile,
  });
}
