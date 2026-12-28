/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* eslint-disable @typescript-eslint/no-deprecated -- uses TCGC APIs marked deprecated (correspondingMethodParams). */

import * as tcgc from "@azure-tools/typespec-client-generator-core";
import { type DiagnosticTarget, type ModelProperty, NoTarget } from "@typespec/compiler";
import * as http from "@typespec/http";
import * as go from "../codemodel/index.js";
import { AzcorePackageNames, GeneratedHelperNames } from "../naming/mappings.js";
import {
  capitalize,
  createOptionsTypeDescription,
  createResponseEnvelopeDescription,
  ensureNameCase,
  getEscapedReservedName,
} from "../naming/naming.js";
import { AdapterError } from "./errors.js";
import * as helpers from "./helpers.js";
import { TypeAdapter } from "./types.js";

/**
 * used to convert tcgc clients and their methods to Go code model types
 */
export class ClientAdapter {
  private readonly ta: TypeAdapter;

  // track all of the client and parameter group params across all operations
  // as not every option might contain them, and parameter groups can be shared
  // across multiple operations
  private readonly clientParams: Map<string, go.MethodParameter>;

  // track parameter groups created from model types across all operations to avoid duplicate
  // group types. each method has its own group instance as the argument name is per method.
  private readonly parameterGroups: Map<string, go.ParameterGroup>;

  // the instantiable clients whose client hierarchy sets the API version on each request
  private readonly clientManagedAPIVersions: Set<go.Client>;

  // the module-level cloud service configurations, keyed by target cloud
  private readonly cloudConfigurations: Map<
    string,
    {
      configuration: go.ServiceConfiguration;
      sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>;
    }
  >;

  // token credential audiences of constructable clients without service configurations
  private readonly legacyAudiences: Array<{
    audience: string;
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>;
  }>;

  // maps the options types and response envelopes synthesized for methods to their source method
  private readonly methodTypeSources = new Map<
    go.Struct | go.ResponseEnvelope,
    { sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>; method: go.MethodType }
  >();

  constructor(ta: TypeAdapter) {
    this.ta = ta;
    this.clientParams = new Map<string, go.MethodParameter>();
    this.parameterGroups = new Map<string, go.ParameterGroup>();
    this.clientManagedAPIVersions = new Set<go.Client>();
    this.cloudConfigurations = new Map();
    this.legacyAudiences = [];
  }

  /**
   * converts all clients and their methods to Go code model types.
   * this includes parameter groups/options types and response envelopes.
   */
  adaptClients() {
    if (
      this.ta.ctx.emitContext.options["single-client"] &&
      this.ta.ctx.sdkPackage.clients.length > 1
    ) {
      throw new AdapterError(
        "InvalidArgument",
        "single-client cannot be enabled when there are multiple clients",
      );
    }
    for (const sdkClient of this.ta.ctx.sdkPackage.clients) {
      // start with instantiable clients and recursively work down
      if (sdkClient.clientInitialization.initializedBy & tcgc.InitializedByFlags.Individually) {
        this.recursiveAdaptClient(sdkClient);
      }
    }

    // after all clients and methods are processed, add all unique parameter groups
    if (this.parameterGroups.size > 0) {
      for (const paramGroup of this.parameterGroups.values()) {
        this.ta.getPkg().paramGroups.push(this.adaptParameterGroup(paramGroup));
      }
    }

    this.ensureUniqueTypeNames();
    this.adaptCloudConfig();
  }

  /**
   * the Go package is flat, so synthesized types (e.g. method options types and response
   * envelopes) can collide with authored type names. report the collisions instead of
   * generating code that doesn't compile.
   */
  private ensureUniqueTypeNames(): void {
    const pkg = this.ta.getPkg();
    const declarations = new Map<string, { decl: object; desc: string }>();
    const collisions = new Array<string>();
    let target: DiagnosticTarget | undefined;

    const add = function (decl: object, name: string, desc: string): void {
      const existing = declarations.get(name);
      if (!existing) {
        declarations.set(name, { decl, desc });
      } else if (existing.decl !== decl) {
        collisions.push(`${desc} collides with ${existing.desc}`);
      }
    };

    for (const model of pkg.models) {
      add(model, model.name, `model ${model.name}`);
    }
    for (const constant of pkg.constants) {
      add(constant, constant.name, `enum ${constant.name}`);
    }
    for (const iface of pkg.interfaces) {
      add(iface, iface.name, `interface ${iface.name}`);
    }
    for (const union of pkg.unions) {
      add(union, union.name, `union ${union.name}`);
    }
    for (const client of pkg.clients) {
      add(client, client.name, `client ${client.name}`);
      if (client.instance?.kind === "constructable") {
        const options = client.instance.options;
        if (options.kind === "clientOptions") {
          add(options, options.name, `client options type ${options.name}`);
        }
      }
    }

    const addMethodTypes = (
      decls: Array<go.Struct | go.ResponseEnvelope>,
      kind: "options type" | "response envelope",
    ): void => {
      for (const decl of decls) {
        const source = this.methodTypeSources.get(decl);
        const countBefore = collisions.length;
        add(
          decl,
          decl.name,
          source
            ? `${kind} ${decl.name} for method ${this.getFullyQualifiedMethodName(source.method)}`
            : `${kind === "options type" ? "parameter group" : kind} ${decl.name}`,
        );
        if (collisions.length > countBefore && !target) {
          target = source?.sdkMethod.__raw?.node;
        }
      }
    };
    addMethodTypes(pkg.paramGroups, "options type");
    addMethodTypes(pkg.responseEnvelopes, "response envelope");

    if (collisions.length > 0) {
      throw new AdapterError("NameCollision", collisions.join("\n"), target);
    }
  }

  private recursiveAdaptClient(
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    parent?: go.Client,
  ): go.Client | undefined {
    if (
      sdkClient.methods.length === 0 &&
      (sdkClient.children === undefined || sdkClient.children.length === 0)
    ) {
      // skip generating empty clients
      return undefined;
    }

    let clientName = helpers.getEffectiveName(sdkClient);

    // to keep compat with existing ARM packages, don't use hierarchically named clients
    if (parent && this.ta.codeModel.type !== "azure-arm") {
      // for hierarchical clients, the child client names are built
      // from the parent client name. this is because tsp allows subclients
      // with the same name. consider the following example.
      //
      // namespace Chat {
      //   interface Completions {
      //     ...
      //   }
      // }
      // interface Completions { ... }
      //
      // we want to generate two clients from this,
      // one name ChatCompletions and the other Completions

      // strip off the Client suffix from the parent client name
      clientName = parent.name.substring(0, parent.name.length - 6) + clientName;
    }

    const docs: go.Docs = {
      summary: sdkClient.summary,
      description: sdkClient.doc,
    };

    if (docs.summary) {
      docs.summary = `${clientName} - ${docs.summary}`;
    } else if (docs.description) {
      docs.description = go.prefixDocWithName(clientName, docs.description);
    } else if (clientName.length > 6) {
      // strip clientName's "Client" suffix
      const groupName = clientName.substring(0, clientName.length - 6);
      docs.summary = `${clientName} contains the methods for the ${groupName} group.`;
    } else {
      // the client name is simply "Client"
      docs.summary = `${clientName} contains the methods for the service.`;
    }

    const goClient = new go.Client(this.ta.getPkg(), clientName, docs);
    goClient.parent = parent;

    // NOTE: per tcgc convention, if there is no param of kind credential
    // it means that the client doesn't require any kind of authentication.
    // HOWEVER, if there *is* a credential param, then the client *does not*
    // automatically support unauthenticated requests. a credential with
    // the noAuth scheme indicates support for unauthenticated requests.

    // bit flags for auth types
    enum AuthTypes {
      Default = 0, // unspecified
      NoAuth = 1, // explicit NoAuth
      WithAuth = 2, // explicit credential
    }

    let authType = AuthTypes.Default;
    if (
      !this.ta.codeModel.options["omit-constructors"] &&
      this.ta.codeModel.root.kind === "containingModule"
    ) {
      // emit a diagnostic indicating that no ctors will be emitted due to containing-module.
      this.ta.ctx.program.reportDiagnostic({
        code: "UnsupportedConfiguration",
        severity: "warning",
        message: "cannot emit client constructors when containing-module is set",
        target: sdkClient.__raw.type ?? NoTarget,
      });
    }
    if (
      (this.ta.codeModel.options["omit-constructors"] ||
        this.ta.codeModel.root.kind === "containingModule") &&
      this.ta.codeModel.options["generate-samples"]
    ) {
      // emit a diagnostic indicating that no examples will be emitted due to containing-module.
      this.ta.ctx.program.reportDiagnostic({
        code: "UnsupportedConfiguration",
        severity: "warning",
        message: "cannot emit examples when containing-module or omit-constructors is set",
        target: sdkClient.__raw.type ?? NoTarget,
      });
    }

    /**
     * processes a credential, potentially adding its supporting client constructor
     *
     * @param goClient the Go client for which to add the constructor
     * @param constructable the constructable for the current Go client
     * @param cred the credential type to process
     * @returns the AuthTypes enum for the credential that was handled, or AuthTypes.Default if none were specified/handled
     */
    const processCredential = (
      goClient: go.Client,
      constructable: go.Constructable,
      cred: http.HttpAuth,
    ): AuthTypes => {
      switch (cred.type) {
        case "noAuth":
          return AuthTypes.NoAuth;
        case "oauth2": {
          const ctor = this.createTokenCredentialCtor(goClient, cred);
          // OAuth2 variants share a TokenCredential constructor; cloud options select the audience.
          if (!constructable.constructors.some((existing) => existing.name === ctor.name)) {
            constructable.constructors.push(ctor);
          }
          return AuthTypes.WithAuth;
        }
        default:
          this.ta.ctx.program.reportDiagnostic({
            code: "UnsupportedAuthenticationScheme",
            severity: "warning",
            message: `unsupported authentication scheme ${cred.type} will be omitted`,
            target: sdkClient.__raw.type ?? NoTarget,
          });
          // return WithAuth as the tsp specifies authentication.
          // this is to avoid adding a WithNoCredential() ctor to
          // clients that might not support it.
          return AuthTypes.WithAuth;
      }
    };

    if (this.ta.codeModel.type === "azure-arm") {
      // to keep compat with pre-tsp codegen we
      // treat all ARM clients as instantiable.
      sdkClient.clientInitialization.initializedBy |= tcgc.InitializedByFlags.Individually;
    }

    // anything other than public means non-instantiable client
    if (sdkClient.clientInitialization.initializedBy & tcgc.InitializedByFlags.Individually) {
      let constructable: go.Constructable | undefined;
      // we skip generating client constructors when emitting into
      // an existing module. this is because the constructor(s) require
      // the module name and version info, and we can't make any
      // assumptions about the names/location.
      if (
        !this.ta.codeModel.options["omit-constructors"] &&
        this.ta.codeModel.root.kind !== "containingModule"
      ) {
        constructable = new go.Constructable(
          go.newClientOptions(this.ta.getPkg(), this.ta.codeModel.type, clientName),
        );
      }
      const cloudEndpoint =
        this.ta.codeModel.type !== "azure-arm"
          ? this.adaptServiceConfigurations(sdkClient, clientName, parent, constructable)
          : undefined;

      for (const param of sdkClient.clientInitialization.parameters) {
        switch (param.kind) {
          case "credential":
            if (!constructable) {
              continue;
            }
            switch (param.type.kind) {
              case "credential":
                authType |= processCredential(goClient, constructable, param.type.scheme);
                break;
              case "union": {
                const variantKinds = new Array<string>();
                for (const variantType of param.type.variantTypes) {
                  variantKinds.push(variantType.scheme.type);
                  // emit the support credential kinds and skip any unsupported ones.
                  // this prevents emitting the WithNoCredential constructor in cases
                  // where it might not actually be supported.
                  authType |= processCredential(goClient, constructable, variantType.scheme);
                }

                // no supported credential types were specified
                if (authType === AuthTypes.Default) {
                  throw new AdapterError(
                    "UnsupportedTsp",
                    `credential scheme types ${variantKinds.join()} NYI`,
                    param.__raw?.node,
                  );
                }
                continue;
              }
            }
            break;
          case "endpoint": {
            if (this.ta.codeModel.type === "azure-arm") {
              // for ARM, the endpoint is handled via the azcore/arm.Client
              // so we don't need to adapt it.
              continue;
            }

            if (cloudEndpoint) {
              goClient.parameters.push(cloudEndpoint.parameter);
              break;
            }

            let endpointType: tcgc.SdkEndpointType;
            switch (param.type.kind) {
              case "endpoint":
                // single endpoint without any supplemental path
                endpointType = param.type;
                break;
              case "union":
                // this is a union of endpoints. the first is the endpoint plus
                // the supplemental path. the second is a "raw" endpoint which
                // requires the caller to provide the complete endpoint. we only
                // expose the former at present. languages that support overloads
                // MAY support both but it's not a requirement.
                endpointType = param.type.variantTypes[0];
            }

            if (endpointType.templateArguments.length > 0) {
              const leading = findLeadingEndpointPlaceholder(endpointType);
              const leadingIdx = leading?.index ?? 0;
              const leadingArg = endpointType.templateArguments[leadingIdx];
              // NOTE: we force the endpoint param to be a required string,
              // ignoring any authored type or client-side default.
              const adaptedEndpoint = this.adaptURIParam(leadingArg, true);
              adaptedEndpoint.docs.summary = param.summary;
              adaptedEndpoint.docs.description = param.doc;
              goClient.parameters.push(adaptedEndpoint);
              if (constructable) {
                constructable.endpoint = new go.ClientEndpoint(adaptedEndpoint);

                // if the server's URL is *only* the endpoint parameter then we're done.
                // this is the param.type.kind === 'endpoint' case.
                if (endpointType.serverUrl !== `{${leadingArg.serializedName}}`) {
                  // there's either a suffix on the endpoint param, more template arguments, or both.
                  // either way we need to create supplemental info on the constructable.
                  // strip off the first segment which corresponds to the endpoint param as it's not needed.
                  const serverUrl =
                    leading !== undefined
                      ? leading.suffix
                      : endpointType.serverUrl.replace(`{${leadingArg.serializedName}}/`, "");
                  constructable.endpoint.supplemental = new go.SupplementalEndpoint(serverUrl);

                  for (let i = 0; i < endpointType.templateArguments.length; ++i) {
                    if (i === leadingIdx) {
                      continue;
                    }
                    const templateArg = endpointType.templateArguments[i];
                    const adaptedParam = this.adaptURIParam(templateArg, false);
                    adaptedParam.docs.summary = templateArg.summary;
                    adaptedParam.docs.description = templateArg.doc;
                    adaptedParam.isApiVersion = templateArg.isApiVersionParam;
                    if (constructable.endpoint?.kind === "clientEndpoint") {
                      constructable.endpoint.supplemental?.parameters.push(adaptedParam);
                    }
                    if (!go.isRequiredParameter(adaptedParam.style)) {
                      if (constructable.options.kind === "clientOptions") {
                        constructable.options.parameters.push(adaptedParam);
                      } else {
                        throw new AdapterError(
                          "UnsupportedTsp",
                          "optional client parameters for ARM is not supported",
                          templateArg.__raw?.node,
                        );
                      }
                    }
                  }
                }
              }
            }
            break;
          }
          case "method":
            // some client params, notably api-version, can be explicitly
            // defined in the operation signature:
            // e.g. op withQueryApiVersion(@query("api-version") apiVersion: string)
            // these get propagated to sdkMethod.operation.parameters thus they
            // will be adapted in adaptMethodParameters()

            // when the azcore API version policy is used, header/query API version
            // params are emitted inline as literals and no field is emitted on the client.
            // otherwise, the client hierarchy has an API version field. see
            // getClientManagedAPIVersionParam() for when this is the case.
            continue;
        }
      }

      // when the clients manage the API version, all clients in the hierarchy
      // share a single API version field that's initialized by the constructor.
      const clientManagedAPIVersion = this.getClientManagedAPIVersionParam(sdkClient);
      if (clientManagedAPIVersion) {
        this.clientManagedAPIVersions.add(goClient);
        goClient.parameters.push(this.adaptAPIVersionParameter(goClient, clientManagedAPIVersion));
      }

      if (constructable) {
        goClient.instance = constructable;
        constructable.clientManagedAPIVersion = clientManagedAPIVersion !== undefined;
        if (cloudEndpoint) {
          constructable.endpoint = cloudEndpoint;
        }

        if (
          this.ta.codeModel.type !== "azure-arm" &&
          !sdkClient.clientInitialization.serviceConfigurations?.configurations.length
        ) {
          this.recordLegacyAudience(sdkClient, constructable);
        }

        // if no authentication type was specified, or the noAuth scheme was
        // explicitly specified, then include the WithNoCredential constructor
        if (authType === AuthTypes.Default || (authType & AuthTypes.NoAuth) !== 0) {
          goClient.instance.constructors.push(
            new go.Constructor(this.ta.getPkg(), `New${clientName}WithNoCredential`),
          );
        }

        // propagate ctor params to all client ctors, omitting any cloud-resolved endpoint field
        const cloudEndpointField = cloudEndpoint?.parameter;
        const cloudTemplateCtorParams =
          cloudEndpoint?.parameters.filter((param) => go.isRequiredParameter(param.style)) ?? [];
        for (const constructor of goClient.instance.constructors) {
          constructor.parameters.push(
            ...cloudTemplateCtorParams,
            ...goClient.parameters.filter((param) => param !== cloudEndpointField),
          );
        }
      }
    } else if (parent) {
      // this is a sub-client. it will share the client/host params of the parent.
      // NOTE: we must propagate parent params before a potential recursive call
      // to create a child client that will need to inherit our client params.
      if (parent.instance?.kind === "templatedHost") {
        goClient.instance = parent.instance;
      }

      // make a copy of the client params. this is to prevent
      // client method params from being shared across clients
      // as not all client method params might be uniform.
      goClient.parameters = new Array<go.ClientParameter>(...parent.parameters);
      if (
        this.isClientManagedAPIVersion(parent) &&
        collectAPIVersionParams(sdkClient).length === 0
      ) {
        // no operations in this client hierarchy use the API version
        goClient.parameters = goClient.parameters.filter((p) => !go.isAPIVersionParameter(p));
      }
    } else {
      throw new AdapterError(
        "InternalError",
        `uninstantiable client ${sdkClient.name} has no parent`,
      );
    }

    if (sdkClient.children && sdkClient.children.length > 0) {
      for (const child of sdkClient.children) {
        const subClient = this.recursiveAdaptClient(child, goClient);
        // for ARM we skip adding client accessors as we use a customized
        // client factory instead of hierarchical clients.
        if (subClient && this.ta.codeModel.type !== "azure-arm") {
          this.adaptClientAccessor(sdkClient, child, goClient, subClient);
        }
      }
    }

    for (const sdkMethod of sdkClient.methods) {
      this.adaptMethod(sdkMethod, goClient);
    }

    if (
      this.ta.codeModel.type === "azure-arm" &&
      goClient.clientAccessors.length === 0 &&
      goClient.methods.length === 0
    ) {
      // this is the service client. to keep compat with existing
      // ARM SDKs we skip adding it to the code model in favor of
      // the synthesized client factory.
    } else {
      this.ta.getPkg().clients.push(goClient);
    }
    return goClient;
  }

  /**
   * adapts paired TCGC serviceConfigurations for cloud configuration and endpoint resolution.
   * the configurations are registered in the module's cloud config when constructable is defined.
   *
   * @param sdkClient the client whose service configurations to adapt
   * @param clientName the name of the Go client type
   * @param parent the Go client's parent in a hierarchical client
   * @param constructable the constructable for the Go client, if constructors are emitted
   * @returns the cloud-resolved endpoint when the configurations supply the endpoint
   */
  private adaptServiceConfigurations(
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    clientName: string,
    parent: go.Client | undefined,
    constructable?: go.Constructable,
  ): go.CloudEndpoint | undefined {
    const catalog = sdkClient.clientInitialization.serviceConfigurations;
    if (!catalog || catalog.configurations.length === 0) {
      return undefined;
    }

    interface ResolvedCloudEndpoint {
      endpointUrl: string;
      supplementalPath?: string;
      templateArguments: ReadonlyArray<tcgc.SdkPathParameter>;
    }

    const resolveCloudEndpoint = (
      endpoint: tcgc.SdkEndpointType,
    ): ResolvedCloudEndpoint | undefined => {
      const leading = findLeadingEndpointPlaceholder(endpoint);
      if (!leading) {
        return {
          endpointUrl: endpoint.serverUrl,
          templateArguments: endpoint.templateArguments,
        };
      }
      const { index: leadingIdx, suffix } = leading;
      const leadingArg = endpoint.templateArguments[leadingIdx];
      if (
        leadingArg.isApiVersionParam ||
        typeof leadingArg.clientDefaultValue !== "string" ||
        leadingArg.clientDefaultValue.trim().length === 0
      ) {
        return undefined;
      }
      const leadingPlaceholder = `{${leadingArg.serializedName}}`;
      if (suffix.includes(leadingPlaceholder)) {
        throw new AdapterError(
          "UnsupportedTsp",
          `defaulted endpoint parameter "${leadingArg.serializedName}" cannot also appear in the trailing path "${suffix}"`,
          leadingArg.__raw?.node ?? sdkClient.__raw.type,
        );
      }
      return {
        endpointUrl: leadingArg.clientDefaultValue,
        supplementalPath: suffix.length > 0 ? suffix : undefined,
        templateArguments: endpoint.templateArguments.filter((_, idx) => idx !== leadingIdx),
      };
    };

    const defaultConfig = catalog.configurations[0];
    const defaultResolved = resolveCloudEndpoint(defaultConfig.endpoint);
    const usesCloudEndpoint = defaultResolved !== undefined;
    const resolvedEndpoints = new Map<tcgc.SdkServiceConfiguration, ResolvedCloudEndpoint>();

    // verify that all configurations use a consistent endpoint mode
    for (const config of catalog.configurations) {
      const resolved = resolveCloudEndpoint(config.endpoint);
      if ((resolved !== undefined) !== usesCloudEndpoint) {
        throw new AdapterError(
          "UnsupportedTsp",
          "service configurations must consistently use either cloud endpoints or an explicit endpoint parameter",
          sdkClient.__raw.type,
        );
      }
      if (resolved) {
        resolvedEndpoints.set(config, resolved);
      }
    }

    const areURIParamsEquivalent = (a: go.URIParameter, b: go.URIParameter): boolean => {
      const sameDefault =
        go.isClientSideDefault(a.style) && go.isClientSideDefault(b.style)
          ? a.style.defaultValue === b.style.defaultValue
          : a.style === b.style;
      return (
        a.name === b.name &&
        a.uriPathSegment === b.uriPathSegment &&
        a.isApiVersion === b.isApiVersion &&
        a.type.kind === b.type.kind &&
        go.getTypeDeclaration(a.type, this.ta.getPkg()) ===
          go.getTypeDeclaration(b.type, this.ta.getPkg()) &&
        sameDefault
      );
    };

    if (!usesCloudEndpoint) {
      const baseEndpoint = defaultConfig.endpoint;
      const baseLeadingIdx = findLeadingEndpointPlaceholder(baseEndpoint)?.index ?? 0;
      const baseRemaining = baseEndpoint.templateArguments.filter(
        (_, idx) => idx !== baseLeadingIdx,
      );
      for (const config of catalog.configurations.slice(1)) {
        const candidate = config.endpoint;
        if (
          candidate.serverUrl !== baseEndpoint.serverUrl ||
          candidate.templateArguments.length !== baseEndpoint.templateArguments.length
        ) {
          throw new AdapterError(
            "UnsupportedTsp",
            "caller-supplied endpoint service configurations must use an identical endpoint template and parameters across clouds",
            sdkClient.__raw.type,
          );
        }
        const candidateLeadingIdx = findLeadingEndpointPlaceholder(candidate)?.index ?? 0;
        if (
          !areURIParamsEquivalent(
            this.adaptURIParam(baseEndpoint.templateArguments[baseLeadingIdx], true),
            this.adaptURIParam(candidate.templateArguments[candidateLeadingIdx], true),
          )
        ) {
          throw new AdapterError(
            "UnsupportedTsp",
            "caller-supplied endpoint service configurations must use an identical endpoint template and parameters across clouds",
            sdkClient.__raw.type,
          );
        }
        const candidateRemaining = candidate.templateArguments.filter(
          (_, idx) => idx !== candidateLeadingIdx,
        );
        for (let i = 0; i < baseRemaining.length; ++i) {
          const baseParam = this.adaptURIParam(baseRemaining[i], false);
          const candidateParam = this.adaptURIParam(candidateRemaining[i], false);
          if (!areURIParamsEquivalent(baseParam, candidateParam)) {
            throw new AdapterError(
              "UnsupportedTsp",
              "caller-supplied endpoint service configurations must use an identical endpoint template and parameters across clouds",
              sdkClient.__raw.type,
            );
          }
        }
      }
    }

    const dedupedConfigs = new Array<{
      config: tcgc.SdkServiceConfiguration;
      entry: go.ServiceConfiguration;
    }>();
    const seenTargets = new Map<
      string,
      { config: tcgc.SdkServiceConfiguration; entry: go.ServiceConfiguration }
    >();
    let sharedScopeSuffix: string | undefined;
    // TCGC only synthesizes the audience enum when every OAuth2 scope is "<audience>/.default"
    const unappliedAudienceMembers = catalog.audience
      ? undefined
      : tcgc.getClientServiceAudienceOptions(this.ta.ctx, sdkClient.__raw.services[0])?.members;

    for (const config of catalog.configurations) {
      const oauth2Schemes = new Array<http.Oauth2Auth<http.OAuth2Flow[]>>();
      for (const option of config.authentication.options) {
        for (const scheme of option.schemes) {
          if (scheme.type === "oauth2") {
            oauth2Schemes.push(scheme);
          }
        }
      }
      if (oauth2Schemes.length === 0) {
        throw new AdapterError(
          "UnsupportedTsp",
          `service configuration "${config.name}" must define an OAuth2 authentication scheme`,
          sdkClient.__raw.type,
        );
      }

      let configAudience: string | undefined;
      for (const scheme of oauth2Schemes) {
        if (scheme.flows.length === 0) {
          throw new AdapterError(
            "InternalError",
            `no flows defined for credential type ${scheme.type}`,
            scheme.model,
          );
        } else if (scheme.flows[0].scopes.length === 0) {
          throw new AdapterError(
            "InternalError",
            `no scopes defined for credential type ${scheme.type}`,
            scheme.model,
          );
        } else if (scheme.flows[0].scopes.length > 1) {
          throw new AdapterError(
            "InternalError",
            `too many scopes defined for credential type ${scheme.type}`,
            scheme.model,
          );
        }
        const rawScope = scheme.flows[0].scopes[0].value;
        const lastSlash = rawScope.lastIndexOf("/");
        const audience = lastSlash > 0 ? rawScope.substring(0, lastSlash) : "";
        const scopeSuffix = lastSlash > 0 ? rawScope.substring(lastSlash) : "";
        if (!audience || /^[a-z][a-z0-9+.-]*:\/$/i.test(audience) || scopeSuffix.length <= 1) {
          throw new AdapterError(
            "UnsupportedTsp",
            `OAuth2 scope "${rawScope}" must have the form "<audience>/<scope>"`,
            scheme.model,
          );
        }
        if (sharedScopeSuffix === undefined) {
          sharedScopeSuffix = scopeSuffix;
        } else if (sharedScopeSuffix !== scopeSuffix) {
          throw new AdapterError(
            "UnsupportedTsp",
            `service configurations must share a uniform OAuth2 scope suffix, got "${sharedScopeSuffix}" and "${scopeSuffix}"`,
            scheme.model,
          );
        }
        if (configAudience === undefined) {
          configAudience = audience;
        } else if (configAudience !== audience) {
          throw new AdapterError(
            "UnsupportedTsp",
            `service configuration "${config.name}" defines multiple conflicting OAuth2 audiences`,
            scheme.model,
          );
        }
      }

      const target = this.resolveServiceConfigurationTarget(config.name, catalog.audience);
      if (
        target.kind === "custom" &&
        unappliedAudienceMembers &&
        Object.hasOwn(unappliedAudienceMembers, config.name)
      ) {
        throw new AdapterError(
          "UnsupportedTsp",
          `@clientServiceAudience member override for service configuration "${config.name}" requires every service configuration's OAuth2 scope to have the form "<audience>/.default"`,
          sdkClient.__raw.type,
        );
      }
      const targetKey = getServiceConfigurationTargetKey(target);
      const resolved = resolvedEndpoints.get(config);
      const entry = new go.ServiceConfiguration(
        config.name,
        target,
        configAudience!,
        resolved?.endpointUrl,
      );
      const existing = seenTargets.get(targetKey);
      if (existing) {
        const existingResolved = resolvedEndpoints.get(existing.config);
        const sameTemplateArgs =
          !resolved ||
          (existingResolved!.supplementalPath === resolved.supplementalPath &&
            existingResolved!.templateArguments.length === resolved.templateArguments.length &&
            existingResolved!.templateArguments.every((baseArg, idx) =>
              areURIParamsEquivalent(
                this.adaptURIParam(baseArg, false),
                this.adaptURIParam(resolved.templateArguments[idx], false),
              ),
            ));
        if (
          existing.entry.audience !== entry.audience ||
          existing.entry.endpoint !== entry.endpoint ||
          !sameTemplateArgs
        ) {
          throw new AdapterError(
            "UnsupportedTsp",
            `service configurations "${existing.entry.name}" and "${entry.name}" map to the same Go cloud target with conflicting values`,
            sdkClient.__raw.type,
          );
        }
      } else {
        // bindings must reference the module-level configuration shared by all clients
        const record = {
          config,
          entry: constructable ? this.registerServiceConfiguration(entry, sdkClient) : entry,
        };
        seenTargets.set(targetKey, record);
        dedupedConfigs.push(record);
      }
    }

    if (!usesCloudEndpoint) {
      return undefined;
    }

    interface AdaptedTemplateArgOccurrence {
      rawArg: tcgc.SdkPathParameter;
      param: go.URIParameter;
      baseType: go.URIParameterWireType;
      style: go.CloudEndpointParameterBinding["style"];
    }

    const occurrencesByParam = new Map<string, Array<AdaptedTemplateArgOccurrence>>();
    const perConfigOccurrences = new Array<{
      entry: go.ServiceConfiguration;
      supplementalPath?: string;
      occurrences: Array<AdaptedTemplateArgOccurrence>;
    }>();

    for (const { config, entry } of dedupedConfigs) {
      const resolved = resolvedEndpoints.get(config)!;
      const configOccurrences = new Array<AdaptedTemplateArgOccurrence>();
      for (const templateArg of resolved.templateArguments) {
        const adapted = this.adaptURIParam(templateArg, false);
        const unwrapped = go.unwrapPtr(adapted.type);
        const occurrence: AdaptedTemplateArgOccurrence = {
          rawArg: templateArg,
          param: adapted,
          baseType: unwrapped,
          style: go.isRequiredParameter(adapted.style)
            ? "required"
            : go.isClientSideDefault(adapted.style)
              ? adapted.style
              : "optional",
        };
        configOccurrences.push(occurrence);
        let group = occurrencesByParam.get(adapted.name);
        if (!group) {
          group = new Array<AdaptedTemplateArgOccurrence>();
          occurrencesByParam.set(adapted.name, group);
        }
        group.push(occurrence);
      }
      perConfigOccurrences.push({
        entry,
        supplementalPath: resolved.supplementalPath,
        occurrences: configOccurrences,
      });
    }

    // identifiers declared by the generated constructor, the packages and package-level
    // declarations it references, plus the client parameters that share its scope.
    // template parameters and the endpoint field must not collide with any of these.
    // the constructor's locals yield to its params in codegen but are kept here as they
    // determine existing public names. the standard library packages are reserved words
    // so getEscapedReservedName has already renamed them.
    const reservedNames = new Set<string>([
      "internal",
      "options",
      "c",
      "ok",
      "cl",
      "err",
      "client",
      "credential",
      ...AzcorePackageNames,
      ...GeneratedHelperNames,
      clientName,
      ...go.getPackageSymbols(this.ta.getPkg()),
    ]);
    if (constructable?.options.kind === "clientOptions") {
      reservedNames.add(constructable.options.name);
    }
    // optional parameters become client options fields, which are named via ensureNameCase
    const reservedFieldNames = new Set<string>(reservedClientOptionsFields);
    const reserveClientParamName = (name: string): void => {
      reservedNames.add(name);
      reservedFieldNames.add(ensureNameCase(name));
    };
    const collectClientReservedNames = (
      client: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    ): void => {
      reservedNames.add(ensureNameCase(client.name, true));
      for (const initParam of client.clientInitialization.parameters) {
        if (initParam.kind === "method") {
          reserveClientParamName(initParam.name);
          reserveClientParamName(
            getEscapedReservedName(helpers.getEffectiveName(initParam, true), "Param"),
          );
        }
      }
      for (const sdkMethod of client.methods) {
        // the endpoint field and the client's methods share the client type's selector namespace
        reservedNames.add(this.getMethodName(sdkMethod));
        for (const opParam of sdkMethod.operation.parameters) {
          if (opParam.onClient) {
            reserveClientParamName(opParam.name);
            reserveClientParamName(
              getEscapedReservedName(helpers.getEffectiveName(opParam, true), "Param"),
            );
          }
        }
        if (sdkMethod.operation.bodyParam?.onClient) {
          reserveClientParamName(sdkMethod.operation.bodyParam.name);
          reserveClientParamName(
            getEscapedReservedName(
              helpers.getEffectiveName(sdkMethod.operation.bodyParam, true),
              "Param",
            ),
          );
        }
      }
      for (const child of client.children ?? []) {
        collectClientReservedNames(child);
      }
    };
    collectClientReservedNames(sdkClient);

    // a client that's both individually constructable and created by its parent's accessor gets
    // its endpoint field copied by name, so it must reuse the nearest cloud-resolved ancestor's
    // field. the ancestor's name is collision-free here as it was allocated against this subtree.
    let inheritedEndpointField: go.URIParameter | undefined;
    for (let ancestor = parent; ancestor; ancestor = ancestor.parent) {
      if (
        ancestor.instance?.kind === "constructable" &&
        ancestor.instance.endpoint?.kind === "cloudEndpoint"
      ) {
        inheritedEndpointField = ancestor.instance.endpoint.parameter;
        reservedNames.add(inheritedEndpointField.name);
        break;
      }
    }

    const templateParams = new Array<go.URIParameter>();
    const mergedParamByName = new Map<string, go.URIParameter>();
    for (const [paramName, occurrences] of occurrencesByParam) {
      const first = occurrences[0];
      const firstTypeDecl = go.getTypeDeclaration(first.baseType, this.ta.getPkg());
      for (const occ of occurrences.slice(1)) {
        if (
          occ.baseType.kind !== first.baseType.kind ||
          go.getTypeDeclaration(occ.baseType, this.ta.getPkg()) !== firstTypeDecl ||
          occ.param.isApiVersion !== first.param.isApiVersion
        ) {
          throw new AdapterError(
            "UnsupportedTsp",
            `cloud endpoint parameter "${paramName}" has conflicting definitions across service configurations`,
            occ.rawArg.__raw?.node ?? sdkClient.__raw.type,
          );
        }
      }

      const presentInAllConfigs = occurrences.length === dedupedConfigs.length;
      const firstStyle = first.style;
      let mergedStyle: go.ParameterStyle;
      let mergedType: go.URIParameterType;
      if (presentInAllConfigs && occurrences.every((occ) => occ.style === "required")) {
        mergedStyle = "required";
        mergedType = first.baseType;
      } else if (
        presentInAllConfigs &&
        go.isClientSideDefault(firstStyle) &&
        occurrences.every((occ) => areBindingStylesEqual(occ.style, firstStyle))
      ) {
        mergedStyle = firstStyle;
        mergedType = first.baseType;
      } else {
        mergedStyle = "optional";
        mergedType = first.param.isApiVersion ? first.baseType : this.ta.getPtrType(first.baseType);
      }

      // the Go identifier can differ from the TCGC name; the placeholder is preserved in uriPathSegment.
      // the API version is intentionally read from azcore.ClientOptions.APIVersion, so it's exempt from field checks.
      const isOptionsField = !go.isRequiredParameter(mergedStyle) && !first.param.isApiVersion;
      const isReserved = (name: string): boolean =>
        reservedNames.has(name) || (isOptionsField && reservedFieldNames.has(ensureNameCase(name)));
      let goName = getEscapedReservedName(helpers.getEffectiveName(first.rawArg, true), "Param");
      if (isReserved(goName)) {
        const baseName = goName;
        goName = `${baseName}Param`;
        let suffix = 1;
        while (isReserved(goName)) {
          goName = `${baseName}Param${suffix}`;
          ++suffix;
        }
      }
      reservedNames.add(goName);
      if (isOptionsField) {
        reservedFieldNames.add(ensureNameCase(goName));
      }

      const mergedParam = new go.URIParameter(
        goName,
        first.param.uriPathSegment,
        mergedType,
        mergedStyle,
        "client",
      );
      mergedParam.docs.summary = occurrences.find((occ) => occ.rawArg.summary)?.rawArg.summary;
      mergedParam.docs.description = occurrences.find((occ) => occ.rawArg.doc)?.rawArg.doc;
      mergedParam.isApiVersion = first.param.isApiVersion;
      templateParams.push(mergedParam);
      mergedParamByName.set(paramName, mergedParam);

      if (constructable && !go.isRequiredParameter(mergedParam.style)) {
        if (constructable.options.kind === "clientOptions") {
          constructable.options.parameters.push(mergedParam);
        } else {
          throw new AdapterError(
            "UnsupportedTsp",
            "optional client parameters for ARM is not supported",
            first.rawArg.__raw?.node,
          );
        }
      }
    }

    const firstSupplementalPath = perConfigOccurrences[0]?.supplementalPath;
    const hasUniformSupplementalPath = perConfigOccurrences.every(
      ({ supplementalPath }) => supplementalPath === firstSupplementalPath,
    );
    const uniformSupplementalPath = hasUniformSupplementalPath ? firstSupplementalPath : undefined;

    // per-configuration bindings are only needed when a placeholder's segment, style,
    // or supplemental path varies by cloud
    const hasUniformBindings =
      hasUniformSupplementalPath &&
      perConfigOccurrences.every(
        ({ occurrences }) =>
          occurrences.length === templateParams.length &&
          occurrences.every((occ) => {
            const merged = mergedParamByName.get(occ.param.name)!;
            return (
              occ.param.uriPathSegment === merged.uriPathSegment &&
              areBindingStylesEqual(occ.style, merged.style)
            );
          }),
      );
    let bindings: Array<go.CloudEndpointBindings> | undefined;
    if (!hasUniformBindings) {
      bindings = new Array<go.CloudEndpointBindings>();
      for (const { entry, supplementalPath, occurrences } of perConfigOccurrences) {
        const configBindings: go.CloudEndpointBindings = {
          configuration: entry,
          parameters: occurrences.map((occ) => ({
            parameter: mergedParamByName.get(occ.param.name)!,
            uriPathSegment: occ.param.uriPathSegment,
            style: occ.style,
          })),
          supplementalPath,
        };
        // the constructor selects bindings by matching c.Endpoint and c.Audience, so
        // configurations that share both must also share their bindings.
        const sameSelector = bindings.find(
          (other) =>
            other.configuration.endpoint === entry.endpoint &&
            other.configuration.audience === entry.audience,
        );
        if (!sameSelector) {
          bindings.push(configBindings);
        } else if (!areCloudEndpointBindingsEqual(sameSelector, configBindings)) {
          const reason =
            sameSelector.supplementalPath !== configBindings.supplementalPath
              ? "have conflicting supplemental paths"
              : "bind its placeholders differently";
          throw new AdapterError(
            "UnsupportedTsp",
            `service configurations "${sameSelector.configuration.name}" and "${entry.name}" share endpoint "${entry.endpoint}" and audience "${entry.audience}" but ${reason}`,
            sdkClient.__raw.type,
          );
        }
      }
    }

    let endpointFieldParam = inheritedEndpointField;
    if (!endpointFieldParam) {
      let endpointFieldName = "endpoint";
      if (reservedNames.has(endpointFieldName)) {
        endpointFieldName = "hostEndpoint";
        let suffix = 1;
        while (reservedNames.has(endpointFieldName)) {
          endpointFieldName = `hostEndpoint${suffix}`;
          ++suffix;
        }
      }
      endpointFieldParam = new go.URIParameter(
        endpointFieldName,
        endpointFieldName,
        this.ta.getStringType(),
        "required",
        "client",
      );
    }

    return new go.CloudEndpoint(
      endpointFieldParam,
      templateParams,
      bindings,
      uniformSupplementalPath,
    );
  }

  /**
   * registers a client's service configuration in the module-level cloud config.
   * clients that target the same cloud must agree on its audience and endpoint.
   *
   * @returns the module-level configuration shared by all clients targeting the same cloud
   */
  private registerServiceConfiguration(
    entry: go.ServiceConfiguration,
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
  ): go.ServiceConfiguration {
    const targetKey = getServiceConfigurationTargetKey(entry.target);
    const existing = this.cloudConfigurations.get(targetKey)?.configuration;
    if (!existing) {
      this.cloudConfigurations.set(targetKey, { configuration: entry, sdkClient });
      return entry;
    }
    if (existing.audience !== entry.audience || existing.endpoint !== entry.endpoint) {
      throw new AdapterError(
        "UnsupportedTsp",
        `client ${sdkClient.name} defines service configuration "${entry.name}" which conflicts with the "${existing.name}" service configuration of another client targeting the same cloud`,
        sdkClient.__raw.type,
      );
    }
    return existing;
  }

  /**
   * records the token credential audience of a constructable client that
   * doesn't use service configurations so it can be registered for cloud.AzurePublic.
   */
  private recordLegacyAudience(
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    constructable: go.Constructable,
  ): void {
    for (const constructor of constructable.constructors) {
      for (const param of constructor.parameters) {
        if (param.kind === "credentialParam" && param.type.kind === "tokenCredential") {
          // we assume a single scope. this is enforced in createTokenCredentialCtor
          const scope = param.type.scopes[0];
          this.legacyAudiences.push({
            audience: scope.substring(0, scope.lastIndexOf("/")),
            sdkClient,
          });
          return;
        }
      }
    }
  }

  /** builds the module-level cloud config from all registered service configurations and legacy audiences */
  private adaptCloudConfig(): void {
    const root = this.ta.codeModel.root;
    if (root.kind !== "module") {
      return;
    }

    const configurations = [...this.cloudConfigurations.values()].map(
      ({ configuration }) => configuration,
    );
    let publicConfig = this.cloudConfigurations.get(
      getServiceConfigurationTargetKey({ kind: "wellKnown", cloudName: "AzurePublic" }),
    )?.configuration;
    let publicSource = publicConfig ? `the "${publicConfig.name}" service configuration` : "";
    for (const legacy of this.legacyAudiences) {
      if (!publicConfig) {
        publicConfig = new go.ServiceConfiguration(
          "public",
          { kind: "wellKnown", cloudName: "AzurePublic" },
          legacy.audience,
        );
        publicSource = `client ${legacy.sdkClient.name}`;
        configurations.push(publicConfig);
      } else if (legacy.audience !== publicConfig.audience) {
        // all clients read the same cloud.AzurePublic entry so the audiences must agree
        throw new AdapterError(
          "UnsupportedTsp",
          `client ${legacy.sdkClient.name} uses OAuth2 audience "${legacy.audience}" which conflicts with audience "${publicConfig.audience}" of ${publicSource}`,
          legacy.sdkClient.__raw.type,
        );
      }
    }

    if (configurations.length === 0) {
      return;
    }

    // custom cloud variables share the package namespace with all other generated declarations
    const packageSymbols = new Set([...go.getPackageSymbols(root), ...GeneratedHelperNames]);
    for (const { configuration, sdkClient } of this.cloudConfigurations.values()) {
      if (
        configuration.target.kind === "custom" &&
        packageSymbols.has(configuration.target.exportedVarName)
      ) {
        throw new AdapterError(
          "UnsupportedTsp",
          `the Go variable ${configuration.target.exportedVarName} for service configuration "${configuration.name}" collides with another declaration in the package; rename the conflicting declaration for Go with @clientName`,
          sdkClient.__raw.type,
        );
      }
    }

    let serviceName = root.identity;
    const azureSdkPrefix = "github.com/Azure/azure-sdk-for-go/sdk/";
    if (serviceName.startsWith(azureSdkPrefix)) {
      serviceName = serviceName.substring(azureSdkPrefix.length);
    }
    root.cloudConfig = new go.CloudConfig(serviceName, configurations);
  }

  private resolveServiceConfigurationTarget(
    name: string,
    audience?: tcgc.SdkEnumType,
  ): go.ServiceConfigurationTarget {
    switch (name) {
      case "public":
        return { kind: "wellKnown", cloudName: "AzurePublic" };
      case "government":
        return { kind: "wellKnown", cloudName: "AzureGovernment" };
      case "china":
        return { kind: "wellKnown", cloudName: "AzureChina" };
      default: {
        const member = audience?.values.find(
          (v) => v.crossLanguageDefinitionId === `${audience.crossLanguageDefinitionId}.${name}`,
        );
        const customName = member ? helpers.getEffectiveName(member) : ensureNameCase(name);
        return {
          kind: "custom",
          exportedVarName: member?.isExactName ? customName : `Cloud${customName}`,
        };
      }
    }
  }

  /**
   * creates a new Go client constructor using token credential authentication
   *
   * @param goClient the Go client for which to create the constructor
   * @param cred the token credential type
   * @returns a new Go client constructor using token credential authentication
   */
  private createTokenCredentialCtor(
    goClient: go.Client,
    cred: http.Oauth2Auth<http.OAuth2Flow[]>,
  ): go.Constructor {
    if (cred.flows.length === 0) {
      throw new AdapterError(
        "InternalError",
        `no flows defined for credential type ${cred.type}`,
        cred.model,
      );
    } else if (cred.flows[0].scopes.length === 0) {
      throw new AdapterError(
        "InternalError",
        `no scopes defined for credential type ${cred.type}`,
        cred.model,
      );
    } else if (cred.flows[0].scopes.length > 1) {
      throw new AdapterError(
        "InternalError",
        `too many scopes defined for credential type ${cred.type}`,
        cred.model,
      );
    }
    const ctor = new go.Constructor(this.ta.getPkg(), `New${goClient.name}`);
    ctor.parameters.push(
      new go.ClientCredentialParameter(
        "credential",
        new go.TokenCredential(cred.flows[0].scopes.map((each) => each.value)),
      ),
    );
    return ctor;
  }

  /**
   * converts a tcgc client accessor method to a Go client accessor method
   *
   * @param sdkParent the tcgc client that contains the accessor method
   * @param sdkChild the tcgc client accessor method to convert
   * @param goClient the client to which the method belongs
   * @param subClient the sub-client type that the method returns
   */
  private adaptClientAccessor(
    sdkParent: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    sdkChild: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    goClient: go.Client,
    subClient: go.Client,
  ): void {
    const clientAccessor = new go.ClientAccessor(`New${subClient.name}`, goClient, subClient);
    clientAccessor.docs.summary = `${clientAccessor.name} creates a new instance of [${go.getTypeDeclaration(subClient, goClient.pkg)}].`;
    for (const param of sdkChild.clientInitialization.parameters) {
      // check if the parent's initializer already has this parameter.
      // if it does then omit it from the method sig as we'll populate
      // the child client's value from the parent.
      let existsOnParent = false;
      for (const clientParam of sdkParent.clientInitialization.parameters) {
        if (clientParam.name === param.name) {
          existsOnParent = true;
          break;
        }
      }
      if (existsOnParent) {
        continue;
      }
      const adaptedParam = new go.Parameter(
        getEscapedReservedName(helpers.getEffectiveName(param, true), "Param"),
        this.ta.getWireType(param.type, true, true),
      );
      adaptedParam.docs.summary = param.summary;
      adaptedParam.docs.description = param.doc;
      clientAccessor.parameters.push(adaptedParam);
    }
    goClient.clientAccessors.push(clientAccessor);
  }

  /**
   * creates a new Go URI parameter from the specified tcgc path parameter
   *
   * @param sdkParam the tcgc parameter to adapt
   * @param isEndpoint when true, the parameter is the caller-supplied endpoint which is
   * always a required string regardless of authoring (e.g. a literal type or default value)
   * @returns the adapted URI parameter
   */
  private adaptURIParam(sdkParam: tcgc.SdkPathParameter, isEndpoint: boolean): go.URIParameter {
    rejectExternalType(sdkParam.type, `endpoint parameter ${sdkParam.name}`, sdkParam.__raw?.node);
    const paramType =
      isEndpoint || sdkParam.isApiVersionParam
        ? this.ta.getStringType()
        : this.ta.getWireType(sdkParam.type, true, false);

    if (go.isURIParameterType(paramType)) {
      const style = isEndpoint ? "required" : this.adaptParameterStyle(sdkParam);
      if (this.ta.codeModel.type === "azure-arm" && !go.isRequiredParameter(style)) {
        throw new AdapterError(
          "UnsupportedTsp",
          "optional client parameters for ARM is not supported",
          sdkParam.__raw?.node,
        );
      }
      const uriParam = new go.URIParameter(
        sdkParam.name,
        sdkParam.serializedName,
        sdkParam.optional && !isEndpoint && !go.isClientSideDefault(style)
          ? this.ta.getPtrType(paramType)
          : paramType,
        style,
        "client",
      );
      uriParam.docs.summary = sdkParam.summary;
      uriParam.docs.description = sdkParam.doc;
      uriParam.isApiVersion = sdkParam.isApiVersionParam;
      return uriParam;
    }
    throw new AdapterError(
      "UnsupportedTsp",
      `unsupported URI parameter type ${paramType.kind}`,
      sdkParam.__raw?.node,
    );
  }

  private adaptMethod(
    sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
    goClient: go.Client,
  ): void {
    const exportOperation =
      (sdkMethod.kind === "basic" || sdkMethod.kind === "paging") &&
      sdkMethod.access !== "internal" &&
      !sdkMethod.response.sseMetadata;
    const naming = new go.MethodNaming(
      helpers.getEffectiveName(sdkMethod, !exportOperation),
      helpers.getEffectiveName(sdkMethod, true, "CreateRequest"),
      helpers.getEffectiveName(sdkMethod, true, "HandleResponse"),
    );

    const getStatusCodes = function (httpOp: tcgc.SdkHttpOperation): Array<number> {
      const statusCodes = new Array<number>();
      for (const response of httpOp.responses) {
        const statusCode = response.statusCodes;
        if (isHttpStatusCodeRange(statusCode)) {
          for (let code = statusCode.start; code <= statusCode.end; ++code) {
            statusCodes.push(code);
          }
        } else {
          statusCodes.push(statusCode);
        }
      }
      return statusCodes;
    };

    const methodName = this.getMethodName(sdkMethod);

    const setLROInfo = function (
      goMethod: go.LROMethod | go.LROPageableMethod,
      sdkMethod:
        | tcgc.SdkLroPagingServiceMethod<tcgc.SdkHttpOperation>
        | tcgc.SdkLroServiceMethod<tcgc.SdkHttpOperation>,
    ): void {
      const lroOptions = helpers.hasDecorator("@useFinalStateVia", sdkMethod.decorators);
      if (lroOptions) {
        goMethod.finalStateVia = <go.FinalStateVia>lroOptions["finalState"];
      }
      if (sdkMethod.lroMetadata.finalResponse?.resultSegments) {
        const resultPath = sdkMethod.lroMetadata.finalResponse.resultSegments.map((segment) => {
          return segment.serializationOptions.json?.name ?? segment.name;
        });
        const finalStep = sdkMethod.lroMetadata.finalStep;
        // azcore's OperationLocationResultPath does not apply when the LRO fetches a separate final response
        const usesFinalResponse =
          finalStep?.kind === "finalOperationLink" ||
          finalStep?.kind === "finalOperationReference" ||
          sdkMethod.lroMetadata.finalStateVia === "original-uri" ||
          sdkMethod.lroMetadata.finalStateVia === "location";
        if (usesFinalResponse) {
          goMethod.finalResponseResultPath = resultPath;
        } else {
          // 'resultSegments' is designed for future extensibility, currently only has one segment
          goMethod.operationLocationResultPath = resultPath.join(".");
        }
      }
    };

    const setPageableInfo = (
      goMethod: go.LROPageableMethod | go.PageableMethod,
      sdkMethod:
        | tcgc.SdkLroPagingServiceMethod<tcgc.SdkHttpOperation>
        | tcgc.SdkPagingServiceMethod<tcgc.SdkHttpOperation>,
    ): ((paramsMap: ParamsMapForPageable, respHeadersMap: RespHeadersMapForPageable) => void) => {
      return (paramsMap: ParamsMapForPageable, respHeadersMap: RespHeadersMapForPageable) => {
        if (sdkMethod.pagingMetadata.nextLinkVerb) {
          switch (sdkMethod.pagingMetadata.nextLinkVerb) {
            case "GET":
              // we default to GET in the ctor for PageableMethod
              break;
            case "POST":
              goMethod.nextLinkVerb = "post";
              break;
            default:
              sdkMethod.pagingMetadata.nextLinkVerb satisfies never;
          }
        }
        goMethod.strategy = this.adaptPagingStrategy(sdkMethod, paramsMap, respHeadersMap);
      };
    };

    const statusCodes = getStatusCodes(sdkMethod.operation);

    let method: go.MethodType;
    let applyPageableInfo:
      | ((paramsMap: ParamsMapForPageable, respHeadersMap: RespHeadersMapForPageable) => void)
      | undefined;
    switch (sdkMethod.kind) {
      case "basic":
        if (sdkMethod.response.sseMetadata) {
          method = new go.SseMethod(
            methodName,
            goClient,
            sdkMethod.operation.path,
            sdkMethod.operation.verb,
            statusCodes,
            naming,
          );
        } else {
          method = new go.SyncMethod(
            methodName,
            goClient,
            sdkMethod.operation.path,
            sdkMethod.operation.verb,
            statusCodes,
            naming,
          );
        }
        break;
      case "paging":
        method = new go.PageableMethod(
          methodName,
          goClient,
          sdkMethod.operation.path,
          sdkMethod.operation.verb,
          statusCodes,
          naming,
        );
        applyPageableInfo = setPageableInfo(method, sdkMethod);
        break;
      case "lro":
        method = new go.LROMethod(
          methodName,
          goClient,
          sdkMethod.operation.path,
          sdkMethod.operation.verb,
          statusCodes,
          naming,
        );
        setLROInfo(method, sdkMethod);
        break;
      case "lropaging":
        method = new go.LROPageableMethod(
          methodName,
          goClient,
          sdkMethod.operation.path,
          sdkMethod.operation.verb,
          statusCodes,
          naming,
        );
        setLROInfo(method, sdkMethod);
        applyPageableInfo = setPageableInfo(method, sdkMethod);
        break;
      default:
        sdkMethod satisfies never;
        throw new AdapterError("UnsupportedTsp", "unreachable");
    }

    method.docs.summary = sdkMethod.summary;
    method.docs.description = sdkMethod.doc;
    goClient.methods.push(method);
    const pageableInfo = this.populateMethod(sdkMethod, method);

    // NOTE: we can't apply pageable info until the method has been populated
    applyPageableInfo?.(pageableInfo.params, pageableInfo.respHeaders);
  }

  /**
   * creates the pageable strategy based on the method definition.
   * returns undefined if no strategy is required.
   *
   * @param sdkMethod the tcgc pageable method for which to create a strategy
   * @returns the pageable strategy or undefined
   */
  private adaptPagingStrategy(
    sdkMethod:
      | tcgc.SdkLroPagingServiceMethod<tcgc.SdkHttpOperation>
      | tcgc.SdkPagingServiceMethod<tcgc.SdkHttpOperation>,
    paramsMap: ParamsMapForPageable,
    respHeadersMap: RespHeadersMapForPageable,
  ): go.PageableStrategyKind | undefined {
    const buildNextLinkPath = (
      segments: Array<tcgc.SdkServiceResponseHeader | tcgc.SdkModelPropertyType>,
    ): Array<go.ModelField> => {
      // build the field path for the next link segments
      const nextLinkPath = new Array<go.ModelField>();
      for (const segment of segments) {
        if (segment.kind !== "property") {
          throw new AdapterError(
            "InternalError",
            `unexpected kind ${segment.kind} for next link segment in operation ${sdkMethod.name}`,
            sdkMethod.__raw?.node,
          );
        }

        const nextLinkField = this.ta.fieldsMap.get(segment);
        if (!nextLinkField) {
          // the most likely explanation for this is lack of reference equality
          throw new AdapterError(
            "InternalError",
            `missing next link field name ${segment.name} for operation ${sdkMethod.name}`,
            sdkMethod.__raw?.node,
          );
        }
        nextLinkPath.push(nextLinkField);
      }
      return nextLinkPath;
    };

    if (sdkMethod.pagingMetadata.nextLinkOperation) {
      throw new AdapterError("UnsupportedTsp", "next page operation NYI", sdkMethod.__raw?.node);
    } else if (sdkMethod.pagingMetadata.nextLinkSegments) {
      const strategy = new go.PageableStrategyNextLink(
        buildNextLinkPath(sdkMethod.pagingMetadata.nextLinkSegments),
      );
      strategy.reinjectedParams = this.adaptPageableMethodReinjectionParams(sdkMethod, paramsMap);
      return strategy;
    } else if (
      sdkMethod.pagingMetadata.continuationTokenParameterSegments &&
      sdkMethod.pagingMetadata.continuationTokenResponseSegments
    ) {
      const tokenReq = sdkMethod.pagingMetadata.continuationTokenParameterSegments[0];
      const tokenResp = sdkMethod.pagingMetadata.continuationTokenResponseSegments[0];

      // find the continuation token parameter
      let requestToken: go.HeaderScalarParameter | go.QueryScalarParameter;
      switch (tokenReq.kind) {
        case "method": {
          const tokenParams = paramsMap.get(tokenReq);
          const tokenParam = tokenParams?.[0];
          if (!tokenParam) {
            throw new AdapterError(
              "InternalError",
              `missing continuation token request parameter name ${tokenReq.name} for operation ${sdkMethod.name}`,
              sdkMethod.__raw?.node,
            );
          }
          if (
            tokenParams?.length !== 1 ||
            tokenParam.kind === "queryCollectionParam" ||
            tokenParam.kind === "queryMapParam" ||
            (go.isQueryParameter(tokenParam) && tokenParam.queryExpansion)
          ) {
            throw new AdapterError(
              "InternalError",
              `unexpected collection continuation token request parameter ${tokenReq.name} for operation ${sdkMethod.name}`,
              sdkMethod.__raw?.node,
            );
          }
          requestToken = tokenParam;
          break;
        }
        default:
          throw new AdapterError(
            "InternalError",
            `unhandled continuationTokenParameterSegment kind ${tokenReq.kind}`,
            tokenReq.__raw?.node,
          );
      }

      // find the continuation token response
      let responseToken: go.HeaderScalarResponse | go.PageableStrategyNextLink;
      switch (tokenResp.kind) {
        case "property": {
          responseToken = new go.PageableStrategyNextLink(
            buildNextLinkPath(sdkMethod.pagingMetadata.continuationTokenResponseSegments),
          );
          break;
        }
        case "responseheader": {
          const tokenHeader = respHeadersMap.get(tokenResp);
          if (!tokenHeader) {
            throw new AdapterError(
              "InternalError",
              `missing continuation token response header name ${tokenResp.name} for operation ${sdkMethod.name}`,
              sdkMethod.__raw?.node,
            );
          }
          responseToken = tokenHeader;
          break;
        }
        default:
          throw new AdapterError(
            "InternalError",
            `missing continuation token`,
            sdkMethod.__raw?.node,
          );
      }
      return new go.PageableStrategyContinuationToken(requestToken, responseToken);
    }

    // operation is pageable but doesn't yet support fetching subsequent pages
    return undefined;
  }

  /**
   * converts the method parameters that must be added to next link requests.
   *
   * @param method the tcgc pageable method
   * @param paramsMap maps tcgc method parameters to Go parameters
   * @returns the query parameters to add to next link requests
   */
  private adaptPageableMethodReinjectionParams(
    method:
      | tcgc.SdkLroPagingServiceMethod<tcgc.SdkHttpOperation>
      | tcgc.SdkPagingServiceMethod<tcgc.SdkHttpOperation>,
    paramsMap: ParamsMapForPageable,
  ): Array<go.QueryParameter> {
    if (!method.pagingMetadata.nextLinkReInjectedParametersSegments) {
      return [];
    }

    const paramsForReinjection = new Array<go.QueryParameter>();
    for (const reinjectedParamSegment of method.pagingMetadata
      .nextLinkReInjectedParametersSegments) {
      for (const reinjectedParam of reinjectedParamSegment) {
        if (reinjectedParam.kind !== "method") {
          throw new AdapterError(
            "InternalError",
            `unexpected next link re-injection parameter kind ${reinjectedParam.kind}`,
            reinjectedParam.__raw?.node,
          );
        }
        const goParams = paramsMap.get(reinjectedParam);
        if (!goParams) {
          throw new AdapterError(
            "InternalError",
            `missing re-injection parameter name ${reinjectedParam.name} for operation ${method.name}`,
            method.__raw?.node,
          );
        }
        for (const goParam of goParams) {
          if (goParam.kind !== "headerScalarParam") {
            paramsForReinjection.push(goParam);
          }
        }
      }
    }
    return paramsForReinjection;
  }

  private populateMethod(
    sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
    method: go.MethodType | go.NextPageMethod,
  ): { params: ParamsMapForPageable; respHeaders: RespHeadersMapForPageable } {
    if (method.kind === "nextPageMethod") {
      throw new AdapterError(
        "UnsupportedTsp",
        `unsupported method kind ${sdkMethod.kind}`,
        sdkMethod.__raw?.node,
      );
    }

    const prefix = this.ta.ctx.emitContext.options["single-client"]
      ? ""
      : method.receiver.type.name;
    let optionalParamsGroupName = `${prefix}${method.kind === "pageableMethod" ? ensureNameCase(method.naming.operationMethod) : ensureNameCase(method.name)}Options`;
    if (sdkMethod.access === "internal") {
      optionalParamsGroupName = ensureNameCase(optionalParamsGroupName, true);
    }
    method.optionalParamsGroup = new go.ParameterGroup(
      this.ta.getPkg(),
      "options",
      optionalParamsGroupName,
      false,
      "method",
    );
    method.optionalParamsGroup.docs.summary = createOptionsTypeDescription(
      optionalParamsGroupName,
      this.getFullyQualifiedMethodName(method),
    );
    const respInfo = this.adaptResponseEnvelope(sdkMethod, method);
    method.returns = respInfo.respEnv;

    const paramMapping = this.adaptMethodParameters(sdkMethod, method);

    // must happen before anything captures a parameter's name (e.g. ParameterRef)
    ensureUniqueSignatureNames(method, this.ta.getPkg());

    // check if the method takes a binary body with an explicit content-type param.
    // if it does, then we need to fix up the body param to reference it. we must
    // do this after adapting all of the method parameters.
    const binaryBodyParam = method.parameters.find(
      (param) => param.kind === "bodyParam" && param.bodyFormat === "binary",
    );
    const contentTypeParam = method.parameters.find(
      (param) =>
        param.kind === "headerScalarParam" &&
        param.headerName.match(/^content-type$/i) &&
        param.style !== "literal",
    );
    if (binaryBodyParam && contentTypeParam) {
      // note that when content-type is a param, the defaultContentType on
      // the body param will be a '*/*' literal. we want to replace that
      // with the discrete param. if the param is optional, then we'll treat
      // it as a client-side default.
      const bodyParam = <go.BodyParameter>binaryBodyParam;
      switch (contentTypeParam.style) {
        case "optional":
          // convert the literal to a client-side default
          contentTypeParam.style = new go.ClientSideDefault(bodyParam.contentType as go.Literal);
          bodyParam.contentType = new go.ParameterRef(contentTypeParam.name);
          break;
        case "required":
          bodyParam.contentType = new go.ParameterRef(contentTypeParam.name);
          break;
        default: {
          if (go.isClientSideDefault(contentTypeParam.style)) {
            bodyParam.contentType = new go.ParameterRef(contentTypeParam.name);
          } else {
            throw new AdapterError(
              "UnsupportedTsp",
              `unexpected content-type style ${contentTypeParam.style}`,
              sdkMethod.__raw?.node,
            );
          }
        }
      }
    }

    if (method.kind === "sseMethod") {
      let name = "LastEventID";
      let suffix = 0;
      while (method.optionalParamsGroup.params.some((param) => param.name === name)) {
        name = `LastEventID${++suffix}`;
      }
      const lastEventID = new go.SseLastEventIDParameter(name);
      lastEventID.group = method.optionalParamsGroup;
      method.optionalParamsGroup.params.push(lastEventID);
      method.parameters.push(lastEventID);
    }

    // we must do this after adapting method params as it can add optional params
    const optionsType = this.adaptParameterGroup(method.optionalParamsGroup);
    this.methodTypeSources.set(optionsType, { sdkMethod, method });
    this.ta.getPkg().paramGroups.push(optionsType);

    if (this.ta.codeModel.options["generate-samples"]) {
      this.adaptHttpOperationExamples(sdkMethod, method, paramMapping.exampleParams);
    }

    return {
      params: paramMapping.paramsMap,
      respHeaders: respInfo.respHeaders,
    };
  }

  private adaptMethodParameters(
    sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
    method: go.MethodType | go.NextPageMethod,
  ): {
    exampleParams: Map<tcgc.SdkHttpParameter, Array<go.MethodParameter>>;
    paramsMap: ParamsMapForPageable;
  } {
    const paramMapping = new Map<tcgc.SdkHttpParameter, Array<go.MethodParameter>>();
    const pageableParamsMap: ParamsMapForPageable = new Map();

    let optionalGroup: go.ParameterGroup | undefined;
    if (method.kind !== "nextPageMethod") {
      // NextPageMethods don't have optional params
      optionalGroup = method.optionalParamsGroup;
      if (go.isLROMethod(method)) {
        optionalGroup.params.push(new go.ResumeTokenParameter());
      }
    }

    // stuff all of the operation parameters into one array for easy traversal
    type OperationParamType =
      | tcgc.SdkBodyParameter
      | tcgc.SdkHeaderParameter
      | tcgc.SdkPathParameter
      | tcgc.SdkQueryParameter
      | tcgc.SdkCookieParameter;
    const allOpParams = new Array<OperationParamType>();
    allOpParams.push(...sdkMethod.operation.parameters);
    if (sdkMethod.operation.bodyParam) {
      allOpParams.push(sdkMethod.operation.bodyParam);
    }

    // Helper function to add a parameter to method.parameters and paramMapping
    const addParameterToMethod = (
      adaptedParam: go.MethodParameter,
      opParam: OperationParamType,
    ) => {
      method.parameters.push(adaptedParam);
      if (!paramMapping.has(opParam)) {
        paramMapping.set(opParam, new Array<go.MethodParameter>());
      }
      paramMapping.get(opParam)?.push(adaptedParam);
    };

    // adds an adapted parameter to the method, moving it to the options group when optional
    const addAdaptedParameter = (adaptedParam: go.MethodParameter, opParam: OperationParamType) => {
      if (
        go.isClientSideDefault(adaptedParam.style) &&
        !adaptedParam.docs.summary &&
        !adaptedParam.docs.description
      ) {
        adaptedParam.docs.summary = helpers.getClientDefaultValueDoc(
          adaptedParam.style.defaultValue,
        );
      }

      addParameterToMethod(adaptedParam, opParam);

      if (adaptedParam.style !== "required" && !go.isLiteralParameter(adaptedParam.style)) {
        // add optional method param to the options param group
        if (!optionalGroup) {
          throw new AdapterError(
            "InternalError",
            `optional parameter ${adaptedParam.name} has no optional parameter group`,
            opParam.__raw?.node,
          );
        }
        adaptedParam.group = optionalGroup;
        optionalGroup.params.push(adaptedParam);
      }
    };

    // we must enumerate parameters, not operation.parameters, as it
    // contains the params in tsp order as well as any spread params.
    for (const param of sdkMethod.parameters) {
      // we need to translate from the method param to its underlying operation param.
      // most params have a one-to-one mapping. however, for spread params, there will
      // be a many-to-one mapping. i.e. multiple params will map to the same underlying
      // operation param. each param corresponds to a field within the operation param.
      const opParam = allOpParams.find((opParam: OperationParamType) => {
        return opParam.correspondingMethodParams.find(
          (methodParam: tcgc.SdkModelPropertyType | tcgc.SdkMethodParameter) => {
            if (param.type.kind === "model") {
              for (const property of getPropertiesWithInherited(param.type)) {
                if (property === methodParam) {
                  return true;
                }
              }
            }
            return methodParam === param;
          },
        );
      });

      if (!opParam) {
        throw new AdapterError(
          "InternalError",
          `didn't find operation parameter for method ${sdkMethod.name} parameter ${param.name}`,
          sdkMethod.__raw?.node,
        );
      }

      if (
        opParam.kind === "header" &&
        opParam.serializedName.match(/^content-type$/i) &&
        param.type.kind === "constant"
      ) {
        // if the body param is optional, then the content-type param is also optional.
        // for optional constants, this has the side effect of the param being treated like
        // a flag which isn't what we want. so, we mark it as required. we ONLY do this
        // if the content-type is a constant (i.e. literal value).
        // the content-type will be conditionally set based on the requiredness of the body.
        // NOTE: we set this on the corresponding method param as it's used when adapting the style.
        // header param will only have one corresponding method param.
        opParam.correspondingMethodParams[0].optional = false;
      }

      const queryType = param.type.kind === "nullable" ? param.type.type : param.type;
      if (
        opParam.kind === "query" &&
        queryType.kind === "model" &&
        opParam.correspondingMethodParams.includes(param)
      ) {
        const style = this.adaptParameterStyle(param);
        const name = getEscapedReservedName(
          helpers.getEffectiveName(param, go.isRequiredParameter(style)),
          "Param",
        );
        const members = this.adaptQueryParameterGroup(
          queryType,
          name,
          go.isRequiredParameter(style),
          optionalGroup,
          opParam.serializedName,
          opParam.explode,
        );
        for (const member of members) {
          addParameterToMethod(member, opParam);
        }
        pageableParamsMap.set(param, members);
        continue;
      }

      let adaptedParam: go.MethodParameter;
      // for the @bodyRoot decorator opParam.type !== param.type which is obviously not a
      // spread parameter. we also need to check the usage flag to disambiguate these cases.
      if (
        opParam.kind === "body" &&
        opParam.type.kind === "model" &&
        opParam.type !== param.type &&
        opParam.type.usage & tcgc.UsageFlags.Spread
      ) {
        const paramStyle = this.adaptParameterStyle(param);
        const paramName = getEscapedReservedName(
          helpers.getEffectiveName(param, paramStyle === "required"),
          "Param",
        );
        // if the param is required then it's always passed by value
        const isRequired = go.isRequiredParameter(paramStyle);
        const contentType = this.adaptContentType(opParam.defaultContentType);
        const getSerializedNameFromProperty = function (
          property: tcgc.SdkModelPropertyType,
        ): string | undefined {
          if (contentType === "JSON") {
            return property.serializationOptions.json?.name;
          }
          if (contentType === "XML") {
            return property.serializationOptions.xml?.name;
          }
          if (contentType === "binary") {
            return property.serializationOptions.multipart?.name;
          }
          return undefined;
        };
        switch (contentType) {
          case "JSON":
          case "XML": {
            // find the corresponding field within the model param so we can get the serialized name
            let serializedName: string | undefined;
            for (const property of opParam.type.properties) {
              if (property.name === param.name) {
                serializedName = getSerializedNameFromProperty(property);
                break;
              }
            }
            if (!serializedName) {
              throw new AdapterError(
                "InternalError",
                `didn't find body model property for spread parameter ${param.name}`,
                param.__raw?.node,
              );
            }
            const paramType = this.ta.getWireType(param.type, true, true);
            adaptedParam = new go.PartialBodyParameter(
              paramName,
              serializedName,
              contentType,
              !isRequired && helpers.isPtrType(paramType)
                ? this.ta.getPtrType(paramType)
                : paramType,
              paramStyle,
            );
            break;
          }
          case "binary":
            if (isMultipartBodyType(opParam.type)) {
              adaptedParam = this.adaptMultipartFormParameter(
                param.name,
                opParam.type,
                paramStyle,
                isRequired,
              );
            } else {
              const contentTypeLiteral = this.ta.getLiteral(
                this.ta.getStringType(),
                opParam.defaultContentType,
              );
              adaptedParam = new go.BodyParameter(
                paramName,
                contentType,
                contentTypeLiteral,
                this.ta.getReadSeekCloser(false),
                paramStyle,
              );
            }
            break;
          default:
            throw new AdapterError(
              "UnsupportedTsp",
              `unsupported spread param content type ${contentType}`,
              opParam.__raw?.node,
            );
        }
      } else if (param.type.kind === "model" && opParam.kind !== "body") {
        // Attempt to handle as a parameter group for non-body parameter
        // TODO: Leverage body parameter as a part of parameter group
        const modelProperties = getPropertiesWithInherited(param.type);
        const correspondingOpParams = new Array<OperationParamType>();

        // Validate all properties map to HTTP params
        for (const property of modelProperties) {
          const propertyOpParam = allOpParams.find((op: OperationParamType) => {
            return op.correspondingMethodParams.find(
              (methodParam: tcgc.SdkModelPropertyType | tcgc.SdkMethodParameter) => {
                return methodParam === property;
              },
            );
          });

          if (!propertyOpParam) {
            // If any property doesn't map to HTTP param it's not a parameter group
            break;
          }
          correspondingOpParams.push(propertyOpParam);
        }
        if (correspondingOpParams.length !== modelProperties.length) {
          // not every property maps to an HTTP param so it's not a parameter group. this is a
          // @bodyRoot model that mixes HTTP metadata with body properties (or whose remaining
          // properties aren't sent, e.g. due to visibility). each operation param it maps to is
          // adapted like a regular param. i.e. required metadata is positional, optional metadata
          // goes in the options, and any body properties are sent as the model.
          const mappedOpParams = allOpParams.filter((op: OperationParamType) =>
            op.correspondingMethodParams.some(
              (methodParam: tcgc.SdkModelPropertyType | tcgc.SdkMethodParameter) =>
                methodParam === param ||
                modelProperties.some((property) => property === methodParam),
            ),
          );
          const requestVisibility = http.resolveRequestVisibility(
            this.ta.ctx.program,
            sdkMethod.operation.__raw.operation,
            sdkMethod.operation.verb,
          );
          const pageableParams = new Array<go.HeaderScalarParameter | go.QueryParameter>();
          for (const mappedOpParam of mappedOpParams) {
            if (mappedOpParam.kind === "body" && mappedOpParam.type.kind === "model") {
              const content = helpers.aggregateProperties(this.ta.ctx, mappedOpParam.type);
              if (
                // additional properties can always be sent
                !content.addlProps &&
                !content.props.some(
                  (prop) =>
                    !prop.__raw ||
                    http.isVisible(this.ta.ctx.program, prop.__raw, requestVisibility),
                )
              ) {
                // none of the body properties are visible in the request (e.g. a GET)
                continue;
              }
            }
            const mappedParam = this.adaptMethodParameter(method, mappedOpParam);
            // metadata docs come from the model property, the body's from the method param
            const docSource = mappedOpParam.kind === "body" ? param : mappedOpParam;
            mappedParam.docs.summary = docSource.summary;
            mappedParam.docs.description = docSource.doc;
            addAdaptedParameter(mappedParam, mappedOpParam);
            switch (mappedParam.kind) {
              case "headerScalarParam":
              case "queryCollectionParam":
              case "queryMapParam":
              case "queryScalarParam":
                pageableParams.push(mappedParam);
            }
          }
          if (
            pageableParams.length > 0 &&
            method.kind !== "nextPageMethod" &&
            go.isPageableMethod(method)
          ) {
            pageableParamsMap.set(param, pageableParams);
          }
          continue;
        } else {
          // Parameter group handling:
          // - Required params stay in the named parameter group
          // - Optional params are moved to the method's options type
          // - If no required params remain, the param group "evaporates"

          // Use the same naming approach as regular parameters for consistency
          const paramGroupName = helpers.getEffectiveName(param.type);

          // Remove the model from codeModel.models if it is a parameter group
          const modelIndex = this.ta.getPkg().models.findIndex((m) => m.name === paramGroupName);
          if (modelIndex >= 0) {
            this.ta.getPkg().models.splice(modelIndex, 1);
          }

          // the group type is shared across methods but the argument name is per method
          const sharedGroup = this.parameterGroups.get(paramGroupName);
          let paramGroup: go.ParameterGroup | undefined;

          // Add each property as a method parameter and associate with the group
          for (let i = 0; i < modelProperties.length; i++) {
            const property = modelProperties[i];
            const propertyOpParam = correspondingOpParams[i];
            const adaptedPropertyParam = this.adaptMethodParameter(method, propertyOpParam);
            adaptedPropertyParam.docs.summary = property.summary;
            adaptedPropertyParam.docs.description = property.doc;

            if (go.isRuntimeValue(adaptedPropertyParam.style)) {
              // there's no formal parameter so it doesn't belong to the group.
              // if the group contains only such params then it evaporates.
              addParameterToMethod(adaptedPropertyParam, propertyOpParam);
              continue;
            }

            if (
              adaptedPropertyParam.style === "required" ||
              go.isLiteralParameter(adaptedPropertyParam.style)
            ) {
              // Required params stay in the named parameter group
              // Create the param group if it doesn't exist yet
              if (!paramGroup) {
                const paramStyle = this.adaptParameterStyle(param);
                const isRequired = go.isRequiredParameter(paramStyle);
                const paramName = getEscapedReservedName(
                  helpers.getEffectiveName(param, isRequired),
                  "Param",
                );

                paramGroup = new go.ParameterGroup(
                  this.ta.getPkg(),
                  paramName,
                  paramGroupName,
                  true, // param group with required params is always required
                  "method",
                );
                if (sharedGroup) {
                  paramGroup.params = sharedGroup.params;
                  paramGroup.docs = sharedGroup.docs;
                } else if (param.type.summary || param.type.doc) {
                  // Use docs from model if present, otherwise generate default description
                  paramGroup.docs.summary = param.type.summary;
                  paramGroup.docs.description = param.type.doc;
                } else {
                  paramGroup.docs.summary = `${paramGroupName} contains a group of parameters for the ${method.receiver.type.name}.${method.name} method.`;
                }
                if (!sharedGroup) {
                  this.parameterGroups.set(paramGroupName, paramGroup);
                }
              }

              adaptedPropertyParam.group = paramGroup;
              addParameterToMethod(adaptedPropertyParam, propertyOpParam);
              // Only add to paramGroup.params if not already present
              if (!paramGroup.params.some((p) => p.name === adaptedPropertyParam.name)) {
                paramGroup.params.push(adaptedPropertyParam);
              }
            } else {
              // Optional params are moved to the method's options type
              if (!optionalGroup) {
                throw new AdapterError(
                  "InternalError",
                  `optional parameter ${property.name} has no optional parameter group`,
                  property.__raw?.node,
                );
              }
              adaptedPropertyParam.group = optionalGroup;
              addParameterToMethod(adaptedPropertyParam, propertyOpParam);
              optionalGroup.params.push(adaptedPropertyParam);
            }
          }
          continue; // Skip regular parameter handling
        }
      } else if (
        opParam.kind === "body" &&
        isMultipartBodyType(opParam.type) &&
        opParam.type.isGeneratedName &&
        opParam.type.properties.length > 1
      ) {
        // an inline multipart body with multiple parts is spread into a param per part
        for (const part of opParam.type.properties) {
          const partStyle = this.adaptParameterStyle(part);
          if (partStyle === "flag") {
            throw new AdapterError(
              "UnsupportedTsp",
              `optional literal multipart part ${part.name} is not supported`,
              part.__raw?.node,
            );
          }
          // literal parts have no formal parameter, their fixed value is always sent
          const isLiteral = go.isLiteralParameter(partStyle);
          const partParam = this.adaptMultipartFormParameter(
            part.name,
            opParam.type,
            partStyle,
            go.isRequiredParameter(partStyle) || isLiteral,
          );
          partParam.docs.summary = part.summary;
          partParam.docs.description = part.doc;
          addParameterToMethod(partParam, opParam);
          if (!go.isRequiredParameter(partStyle) && !isLiteral) {
            if (!optionalGroup) {
              throw new AdapterError(
                "InternalError",
                `optional parameter ${part.name} has no optional parameter group`,
                part.__raw?.node,
              );
            }
            partParam.group = optionalGroup;
            optionalGroup.params.push(partParam);
          }
        }
        continue;
      } else {
        adaptedParam = this.adaptMethodParameter(method, opParam);
        if (method.kind !== "nextPageMethod" && go.isPageableMethod(method)) {
          switch (adaptedParam.kind) {
            case "headerScalarParam":
            case "queryCollectionParam":
            case "queryMapParam":
            case "queryScalarParam":
              pageableParamsMap.set(param, [adaptedParam]);
          }
        }
      }

      adaptedParam.docs.summary = param.summary;
      adaptedParam.docs.description = param.doc;
      addAdaptedParameter(adaptedParam, opParam);
    }

    // client params aren't included in method.parameters so
    // look for them in the operation parameters.
    for (const opParam of allOpParams) {
      if (opParam.onClient) {
        const adaptedParam = this.adaptMethodParameter(method, opParam);
        adaptedParam.docs.summary = opParam.summary;
        adaptedParam.docs.description = opParam.doc;
        method.parameters.unshift(adaptedParam);
        if (!paramMapping.has(opParam)) {
          paramMapping.set(opParam, new Array<go.MethodParameter>());
        }
        paramMapping.get(opParam)?.push(adaptedParam);

        // if the adapted client param is a literal then don't add it to
        // the array of client params as it's not a formal parameter.
        // the only exception is any api version parameter as we need this
        // for generating client constructors.
        if (go.isLiteralParameter(adaptedParam.style) && !go.isAPIVersionParameter(adaptedParam)) {
          continue;
        }

        // we must check via param name and not reference equality. this is because a client param
        // can be used in multiple ways. e.g. a client param "apiVersion" that's used as a path param
        // in one method and a query param in another.
        if (
          !method.receiver.type.parameters.find((v: go.ClientParameter) => {
            return v.name === adaptedParam.name;
          })
        ) {
          // we allow path scalar API version param for ARM as it's part of client options already
          if (
            this.ta.codeModel.type === "azure-arm" &&
            adaptedParam.style !== "literal" &&
            adaptedParam.style !== "required" &&
            (adaptedParam.kind !== "pathScalarParam" || !adaptedParam.isApiVersion)
          ) {
            throw new AdapterError(
              "UnsupportedTsp",
              "optional client parameters for ARM is not supported",
              opParam.__raw?.node,
            );
          }
          method.receiver.type.parameters.push(adaptedParam);
          if (method.receiver.type.instance?.kind === "constructable") {
            // if this is an instantiable client then also add
            // the client parameter to all constructors
            for (const ctor of method.receiver.type.instance.constructors) {
              ctor.parameters.push(adaptedParam);
            }
          }
        }
      }
    }

    if (optionalGroup) {
      const counts = new Map<string, number>();
      const names = new Set(optionalGroup.params.map((param) => param.name));
      for (const param of optionalGroup.params) {
        counts.set(param.name, (counts.get(param.name) ?? 0) + 1);
      }
      for (const param of optionalGroup.params) {
        if (go.isQueryParameter(param) && param.queryExpansion && counts.get(param.name)! > 1) {
          let name = helpers.getEffectiveName({
            name: `${param.queryExpansion.queryParameter}_${param.name}`,
          });
          while (names.has(name)) {
            name += "Param";
          }
          names.add(name);
          param.name = name;
        }
      }
      // params from different locations can share a name (e.g. a query param and an
      // inline multipart part). each becomes a field of the options type so the names
      // must be unique. only the Go name changes, wire names are tracked separately.
      const fieldNames = new Set<string>();
      for (const param of optionalGroup.params) {
        let name = param.name;
        while (fieldNames.has(name)) {
          name += "Param";
        }
        fieldNames.add(name);
        param.name = name;
      }
    }

    return {
      exampleParams: paramMapping,
      paramsMap: pageableParamsMap,
    };
  }

  private adaptContentType(contentTypeStr: string): "binary" | "JSON" | "Text" | "XML" {
    // we only recognize/support JSON, text, and XML content types, so assume anything else is binary
    // NOTE: we check XML before text in order to support text/xml
    let contentType: go.BodyFormat = "binary";
    if (contentTypeStr.match(/json/i)) {
      contentType = "JSON";
    } else if (contentTypeStr.match(/xml/i)) {
      contentType = "XML";
    } else if (contentTypeStr.match(/text/i)) {
      contentType = "Text";
    }
    return contentType;
  }

  /**
   * adapts the provided operation parameter to a Go method parameter
   *
   * @param method the method to which the parameter belongs
   * @param opParam the operation parameter to adapt
   * @returns the adapted Go method parameter
   */
  private adaptMethodParameter(
    method: go.MethodType | go.NextPageMethod,
    opParam:
      | tcgc.SdkBodyParameter
      | tcgc.SdkCookieParameter
      | tcgc.SdkHeaderParameter
      | tcgc.SdkPathParameter
      | tcgc.SdkQueryParameter,
  ): go.MethodParameter {
    if (opParam.isApiVersionParam) {
      if (opParam.kind !== "header" && opParam.kind !== "path" && opParam.kind !== "query") {
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported API version param kind ${opParam.kind}`,
          opParam.__raw?.node,
        );
      }
      return this.adaptAPIVersionParameter(method.receiver.type, opParam);
    }

    let location: go.ParameterLocation = "method";
    const getClientParamsKey = function (
      opParam:
        | tcgc.SdkBodyParameter
        | tcgc.SdkCookieParameter
        | tcgc.SdkHeaderParameter
        | tcgc.SdkPathParameter
        | tcgc.SdkQueryParameter,
    ): string {
      // include the param kind in the key name as a client param can be used
      // in different places across methods (path/query)
      return `${opParam.name}-${opParam.kind}`;
    };

    // note that client params only show up in the operation
    // params which is why we check opParam.onClient.
    if (opParam.onClient) {
      // check if we've already adapted this client parameter
      const clientParam = this.clientParams.get(getClientParamsKey(opParam));
      if (clientParam) {
        return clientParam;
      }
      location = "client";
    }

    // we use the operation param's corresponding method
    // param as the source of truth during adaptation.
    // however, note that some things are only on the
    // operation param.
    if (opParam.correspondingMethodParams.length > 1) {
      // this is only applicable to spread params
      // which should have been handled earlier.
      // so, if we get here, we have a bug elsewhere
      throw new AdapterError(
        "InternalError",
        `unexpected correspondingMethodParams.length of ${opParam.correspondingMethodParams.length}`,
        opParam.__raw?.node,
      );
    }

    const methodParam = opParam.correspondingMethodParams[0];
    if (opParam.kind === "header" || opParam.kind === "path" || opParam.kind === "query") {
      rejectExternalType(
        methodParam.type,
        `${opParam.kind} parameter ${methodParam.name}`,
        opParam.__raw?.node,
      );
    }

    let paramStyle = this.adaptParameterStyle(methodParam);
    if (opParam.kind === "header") {
      const runtimeValue = getRuntimeHeaderValue(opParam);
      if (runtimeValue) {
        paramStyle = new go.RuntimeValue(runtimeValue);
      }
    } else if (opParam.kind === "body") {
      const contentType = this.adaptContentType(opParam.defaultContentType);
      // only force modeled body params to be required (binary payloads can be optional)
      if (
        contentType !== "binary" &&
        (method.httpMethod === "patch" || method.httpMethod === "put")
      ) {
        paramStyle = "required";
      }
    }

    const paramName = getEscapedReservedName(
      helpers.getEffectiveName(methodParam, paramStyle === "required"),
      "Param",
      method.kind === "sseMethod" ? ["streaming"] : undefined,
    );
    // required and literal params are always passed by value
    const byVal = go.isRequiredParameter(paramStyle) || go.isLiteralParameter(paramStyle);

    let adaptedParam: go.MethodParameter;
    switch (opParam.kind) {
      case "body":
        if (isMultipartBodyType(opParam.type)) {
          adaptedParam = this.adaptMultipartFormParameter(
            methodParam.name,
            opParam.type,
            paramStyle,
            byVal,
          );
        } else {
          const contentType = this.adaptContentType(opParam.defaultContentType);
          let bodyType = this.ta.getWireType(methodParam.type, false, true);
          if (contentType === "binary") {
            // tcgc models binary params as 'bytes' but we want an io.ReadSeekCloser
            bodyType = this.ta.getReadSeekCloser(methodParam.type.kind === "array");
          }
          const contentTypeLiteral = this.ta.getLiteral(
            this.ta.getStringType(),
            opParam.defaultContentType,
          );
          adaptedParam = new go.BodyParameter(
            paramName,
            contentType,
            contentTypeLiteral,
            !byVal && helpers.isPtrType(bodyType) ? this.ta.getPtrType(bodyType) : bodyType,
            paramStyle,
          );
          if (contentType === "XML" && methodParam.type.kind === "array") {
            // this is for compat with legacy behavior
            adaptedParam.xmlWrapper = methodParam.type.name;
          }
        }
        break;
      case "cookie":
        // TODO: currently we don't have Azure service using cookie parameter. need to add support if needed in the future.
        throw new AdapterError(
          "UnsupportedTsp",
          "unsupported parameter type cookie",
          opParam.__raw?.node,
        );
      case "header": {
        const type = this.ta.getWireType(methodParam.type, methodParam.type.kind !== "dict", false);
        if (type.kind === "map") {
          if (opParam.serializedName !== "x-ms-meta") {
            throw new AdapterError(
              "InternalError",
              `unexpected kind ${type.kind} for header ${opParam.serializedName}`,
              opParam.__raw?.node,
            );
          }
          adaptedParam = new go.HeaderMapParameter(
            paramName,
            `${opParam.serializedName}-`,
            type,
            paramStyle,
            location,
          );
        } else if (opParam.collectionFormat) {
          if (opParam.collectionFormat === "multi" || opParam.collectionFormat === "form") {
            throw new AdapterError(
              "InternalError",
              `unexpected collection format ${opParam.collectionFormat} for HeaderCollectionParameter`,
              opParam.__raw?.node,
            );
          }
          if (type.kind !== "slice") {
            throw new AdapterError(
              "InternalError",
              `unexpected kind ${type.kind} for HeaderCollectionParameter ${methodParam.name}`,
              opParam.__raw?.node,
            );
          }
          adaptedParam = new go.HeaderCollectionParameter(
            paramName,
            opParam.serializedName,
            type,
            opParam.collectionFormat === "simple" ? "csv" : opParam.collectionFormat,
            paramStyle,
            location,
          );
        } else {
          const type = this.adaptHeaderScalarType(methodParam.type, true);
          adaptedParam = new go.HeaderScalarParameter(
            paramName,
            opParam.serializedName,
            !byVal && helpers.isPtrType(type) ? this.ta.getPtrType(type) : type,
            paramStyle,
            location,
          );
        }
        break;
      }
      case "path": {
        let pathStyle: go.PathParameterStyle = "simple";
        const tspStyleString = opParam.style as string;
        if (!["simple", "path", "label", "matrix"].includes(tspStyleString)) {
          throw new AdapterError(
            "InternalError",
            `unsupported style ${tspStyleString} for parameter ${opParam.serializedName}`,
            opParam.__raw?.node,
          );
        } else {
          pathStyle = tspStyleString as go.PathParameterStyle;
        }

        const paramType = this.adaptPathQueryType(methodParam.type);
        switch (paramType.kind) {
          case "map":
            adaptedParam = new go.PathMapParameter(
              paramName,
              opParam.serializedName,
              !opParam.allowReserved,
              paramType,
              paramStyle,
              location,
              pathStyle,
              opParam.explode,
            );
            break;
          case "slice":
            adaptedParam = new go.PathCollectionParameter(
              paramName,
              opParam.serializedName,
              !opParam.allowReserved,
              paramType,
              opParam.explode,
              paramStyle,
              location,
              pathStyle,
            );
            break;
          case "constant":
          case "encodedBytes":
          case "literal":
          case "scalar":
          case "string":
          case "time":
            adaptedParam = new go.PathScalarParameter(
              paramName,
              opParam.serializedName,
              !opParam.allowReserved,
              !byVal && helpers.isPtrType(paramType) ? this.ta.getPtrType(paramType) : paramType,
              paramStyle,
              location,
              pathStyle,
            );
            break;
          default:
            throw new AdapterError(
              "InternalError",
              `unexpected path scalar parameter type ${methodParam.type.kind}`,
              methodParam.type.__raw?.node,
            );
        }
        break;
      }
      case "query": {
        const paramType = this.adaptPathQueryType(methodParam.type);
        switch (paramType.kind) {
          case "map":
            adaptedParam = new go.QueryMapParameter(
              paramName,
              opParam.serializedName,
              true,
              paramType,
              opParam.explode,
              paramStyle,
              location,
            );
            break;
          case "slice": {
            let format: go.ExtendedCollectionFormat = opParam.explode ? "multi" : "csv";
            if (opParam.collectionFormat) {
              format =
                opParam.collectionFormat === "simple"
                  ? "csv"
                  : opParam.collectionFormat === "form"
                    ? "multi"
                    : opParam.collectionFormat;
            }
            adaptedParam = new go.QueryCollectionParameter(
              paramName,
              opParam.serializedName,
              true,
              paramType,
              format,
              paramStyle,
              location,
            );
            break;
          }
          case "constant":
          case "encodedBytes":
          case "literal":
          case "scalar":
          case "string":
          case "time":
            adaptedParam = new go.QueryScalarParameter(
              paramName,
              opParam.serializedName,
              true,
              !byVal && helpers.isPtrType(paramType) ? this.ta.getPtrType(paramType) : paramType,
              paramStyle,
              location,
            );
            break;
          default:
            throw new AdapterError(
              "InternalError",
              `unexpected query scalar parameter type ${methodParam.type.kind}`,
              methodParam.type.__raw?.node,
            );
        }
        break;
      }
    }

    if (adaptedParam.location === "client") {
      // track client parameter for later use
      this.clientParams.set(getClientParamsKey(opParam), adaptedParam);
    }

    return adaptedParam;
  }

  /**
   * adapts an API version parameter. the ClientOptions.APIVersion setting is used to change the version.
   * when the azcore API version policy is used, the API version is emitted inline as a literal.
   * otherwise, it's a client field that's initialized by the constructor.
   *
   * @param client the client to which the parameter belongs
   * @param opParam the API version parameter to adapt
   * @returns the adapted Go API version parameter
   */
  private adaptAPIVersionParameter(
    client: go.Client,
    opParam: tcgc.SdkHeaderParameter | tcgc.SdkPathParameter | tcgc.SdkQueryParameter,
  ): go.HeaderScalarParameter | go.PathScalarParameter | go.QueryScalarParameter {
    let versionConst: go.ConstantDef | undefined;
    if (opParam.clientDefaultValue) {
      // check if we already have a ConstantDef for this API version.
      versionConst = client.apiVersions.find(
        (e) => e.literal.literal === opParam.clientDefaultValue,
      );
      if (!versionConst) {
        const literalValue = new go.Literal(this.ta.getStringType(), opParam.clientDefaultValue);
        versionConst = new go.ConstantDef(
          `version${ensureNameCase(<string>opParam.clientDefaultValue)}`,
          literalValue,
        );
        client.apiVersions.push(versionConst);
      }
    }

    let paramType: go.Literal | go.String;
    let paramStyle: go.ParameterStyle;
    if (opParam.onClient && this.isClientManagedAPIVersion(client)) {
      paramType = this.ta.getStringType();
      paramStyle = versionConst
        ? new go.ClientSideDefault(new go.Literal(versionConst, versionConst.name))
        : opParam.optional
          ? "optional"
          : "required";
    } else if (versionConst) {
      paramType = new go.Literal(versionConst, versionConst.name);
      paramStyle = opParam.kind === "path" ? new go.ClientSideDefault(paramType) : "literal";
    } else {
      paramType = this.ta.getStringType();
      paramStyle = opParam.optional ? "optional" : "required";
    }

    const paramLoc = opParam.onClient ? "client" : "method";
    let apiVersionParam:
      go.HeaderScalarParameter | go.PathScalarParameter | go.QueryScalarParameter;
    switch (opParam.kind) {
      case "header":
        apiVersionParam = new go.HeaderScalarParameter(
          "apiVersion",
          opParam.serializedName,
          paramType,
          paramStyle,
          paramLoc,
        );
        break;
      case "path":
        apiVersionParam = new go.PathScalarParameter(
          "apiVersion",
          opParam.serializedName,
          true,
          paramType,
          paramStyle,
          paramLoc,
          "simple",
        );
        break;
      case "query":
        apiVersionParam = new go.QueryScalarParameter(
          "apiVersion",
          opParam.serializedName,
          true,
          paramType,
          paramStyle,
          paramLoc,
        );
        break;
    }
    apiVersionParam.isApiVersion = true;
    return apiVersionParam;
  }

  /**
   * returns true if the client, or any of its parents, sets the API version on each request
   *
   * @param client the client to inspect
   * @returns true if the API version is managed by the client hierarchy
   */
  private isClientManagedAPIVersion(client: go.Client): boolean {
    for (let cur: go.Client | undefined = client; cur; cur = cur.parent) {
      if (this.clientManagedAPIVersions.has(cur)) {
        return true;
      }
    }
    return false;
  }

  /**
   * determines if the clients in the hierarchy must set the API version on each request
   * instead of using the azcore API version policy. this is the case when the API version
   * is in the path, or when the API versions span multiple query/header params.
   *
   * @param sdkClient the instantiable client whose hierarchy to inspect
   * @returns the first API version param in the hierarchy, or undefined if the policy can be used
   */
  private getClientManagedAPIVersionParam(
    sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
  ): tcgc.SdkHeaderParameter | tcgc.SdkPathParameter | tcgc.SdkQueryParameter | undefined {
    if (this.ta.codeModel.type === "azure-arm") {
      // ARM clients always use the policy as arm.NewClient doesn't expose its configuration
      return undefined;
    }

    const apiVersionParams = collectAPIVersionParams(sdkClient);
    const locations = new Set(apiVersionParams.map((p) => `${p.kind}-${p.serializedName}`));
    // the policy can only set the API version in a single query/header param.
    // NOTE: operations without an API version intentionally don't disable the policy.
    // the policy applies a ClientOptions.APIVersion override to all requests, including
    // next link pages, so disabling it would stop overriding the API version on those.
    if (apiVersionParams.some((p) => p.kind === "path") || locations.size > 1) {
      return apiVersionParams[0];
    }
    return undefined;
  }

  /**
   * adapts a multipart form body parameter from its tcgc representation.
   * for generated wrapper types (isGeneratedName), unwraps to the inner property
   * named paramName (or the only property when there's just one).
   * for file parts with a fixed content type (e.g. HttpPart<File<"image/png">>),
   * uses a MultipartContent type with the content type baked in.
   */
  private adaptMultipartFormParameter(
    paramName: string,
    paramType: tcgc.SdkModelType,
    paramStyle: go.ParameterStyle,
    byVal: boolean,
  ): go.MultipartFormBodyParameter {
    let paramAsSdkType: tcgc.SdkType = paramType;
    let multipartOptions: tcgc.MultipartOptions | undefined;
    let isExactName = false;
    let partName: string | undefined;
    if (paramType.isGeneratedName) {
      // tcgc wraps inline multipart params in a generated model. when the inline body is
      // spread into multiple method params, select the part corresponding to this param.
      const prop =
        paramType.properties.length === 1
          ? paramType.properties[0]
          : paramType.properties.find((p) => p.name === paramName);
      if (!prop) {
        throw new AdapterError(
          "InternalError",
          `didn't find multipart part for parameter ${paramName}`,
          paramType.__raw?.node,
        );
      }
      paramName = prop.name;
      isExactName = prop.isExactName;
      multipartOptions = prop.serializationOptions.multipart;
      partName = multipartOptions?.name ?? prop.serializedName;
      paramAsSdkType = prop.type;
    }

    let type: go.WireType;
    // only use MultipartContent for file parts with a fixed content type.
    // non-file parts (e.g. HttpPart<{ @body body: float64; @header contentType: "text/plain" }>)
    // should retain their underlying type (e.g. float64).
    if (
      multipartOptions?.isFilePart &&
      multipartOptions.contentType?.type.kind === "constant" &&
      multipartOptions.defaultContentTypes.length === 1
    ) {
      type = this.ta.getMultipartContent(
        paramAsSdkType.kind === "array",
        multipartOptions.defaultContentTypes[0],
      );
      if (!byVal && type.kind === "multipartContent") {
        type = this.ta.getPtrType(type);
      }
    } else if (paramAsSdkType.kind === "bytes" && paramAsSdkType.encode === "bytes") {
      type = this.ta.getReadSeekCloser(false);
    } else if (
      multipartOptions?.isMulti &&
      paramAsSdkType.kind === "array" &&
      paramAsSdkType.valueType.kind === "bytes" &&
      paramAsSdkType.valueType.encode === "bytes"
    ) {
      // repeated raw byte parts (e.g. HttpPart<bytes>[]) are sent as one part per element
      type = this.ta.getReadSeekCloser(true);
    } else {
      type = this.ta.getWireType(paramAsSdkType, true, true);
      if (!byVal && helpers.isPtrType(type)) {
        type = this.ta.getPtrType(type);
      }
    }

    paramName = getEscapedReservedName(
      helpers.getEffectiveName({ name: paramName, isExactName }, paramStyle === "required"),
      "Param",
    );
    // the Go name can be renamed (e.g. to avoid collisions) so the part name is tracked separately
    return new go.MultipartFormBodyParameter(paramName, partName ?? paramName, type, paramStyle);
  }

  private getMethodName(sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>): string {
    let methodName: string;
    const unexport = sdkMethod.access === "internal";
    switch (sdkMethod.kind) {
      case "basic":
        if (sdkMethod.response.sseMetadata) {
          methodName = `${unexport ? "open" : "Open"}${helpers.getEffectiveName(sdkMethod, false)}`;
        } else {
          methodName = helpers.getEffectiveName(sdkMethod, unexport);
          if (unexport) {
            // we add internal to the extra list so we don't end up with a method named "internal"
            // which will collide with an unexported field with the same name. we don't need to
            // do this for pagers/pollers/sse as those methods get extra naming.
            methodName = getEscapedReservedName(methodName, "Method", ["internal"]);
          }
        }
        break;
      case "lro":
      case "lropaging":
        methodName = `${unexport ? "begin" : "Begin"}${helpers.getEffectiveName(sdkMethod, false)}`;
        break;
      case "paging":
        methodName = `${unexport ? "new" : "New"}${helpers.getEffectiveName(sdkMethod, false)}Pager`;
        break;
    }

    return methodName;
  }

  private getFullyQualifiedMethodName(method: go.MethodType): string {
    return `${method.receiver.type.name}.${method.name}`;
  }

  private adaptResponseEnvelope(
    sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
    method: go.MethodType,
  ): { respEnv: go.ResponseEnvelope; respHeaders: RespHeadersMapForPageable } {
    // TODO: add Envelope suffix if name collides with existing type
    const prefix = this.ta.ctx.emitContext.options["single-client"]
      ? ""
      : method.receiver.type.name;
    const methodName =
      go.isLROMethod(method) || go.isPageableMethod(method)
        ? helpers.getEffectiveName(sdkMethod, false)
        : ensureNameCase(method.name);
    let respEnvName = `${prefix}${methodName}Response`;
    if (sdkMethod.access === "internal") {
      respEnvName = ensureNameCase(respEnvName, true);
    }
    const customName = helpers.getClientOption<string>(
      "responseEnvelopeName",
      sdkMethod,
      this.ta.ctx.program,
    );
    if (customName) {
      respEnvName = customName;
    }
    const respEnv = new go.ResponseEnvelope(
      respEnvName,
      {
        summary: createResponseEnvelopeDescription(
          respEnvName,
          this.getFullyQualifiedMethodName(method),
        ),
      },
      method,
    );
    this.methodTypeSources.set(respEnv, { sdkMethod, method });
    this.ta.getPkg().responseEnvelopes.push(respEnv);

    const pageableRespHeadersMap: RespHeadersMapForPageable = new Map();

    // we defer adding a literal content-type header to the response envelope
    // until we know if the response is modeled or not. for modeled responses
    // we elide the content-type header as it's not useful.
    let literalContentTypeHeader: go.HeaderScalarResponse | undefined;

    // add any headers
    const addedHeaders = new Set<string>();
    if (!go.isLROMethod(method)) {
      for (const httpResp of sdkMethod.operation.responses) {
        for (const httpHeader of httpResp.headers) {
          if (addedHeaders.has(httpHeader.serializedName)) {
            continue;
          }

          rejectExternalType(
            httpHeader.type,
            `response header ${httpHeader.serializedName}`,
            httpHeader.__raw?.node,
          );

          const type = this.ta.getWireType(httpHeader.type, httpHeader.type.kind !== "dict", false);
          let headerResp: go.HeaderScalarResponse | go.HeaderMapResponse;
          if (type.kind === "map") {
            if (
              httpHeader.serializedName !== "x-ms-meta" &&
              httpHeader.serializedName !== "x-ms-or"
            ) {
              throw new AdapterError(
                "InternalError",
                `unexpected kind ${type.kind} for header ${httpHeader.serializedName}`,
              );
            }
            headerResp = new go.HeaderMapResponse(
              helpers.getEffectiveName(httpHeader),
              type,
              `${httpHeader.serializedName}-`,
            );
          } else {
            const type = this.adaptHeaderScalarType(httpHeader.type, false);
            headerResp = new go.HeaderScalarResponse(
              helpers.getEffectiveName(httpHeader),
              helpers.isPtrType(type) ? this.ta.getPtrType(type) : type,
              httpHeader.serializedName,
            );
            if (go.isPageableMethod(method)) {
              pageableRespHeadersMap.set(httpHeader, headerResp);
            }
          }

          headerResp.docs.summary = httpHeader.summary;
          headerResp.docs.description = httpHeader.doc;

          if (
            helpers.isOmittedResponseHeader(
              httpHeader,
              sdkMethod,
              this.ta.ctx.program,
              this.ta.codeModel.options,
            )
          ) {
            literalContentTypeHeader = headerResp as go.HeaderScalarResponse;
          } else {
            respEnv.headers.push(headerResp);
          }
          addedHeaders.add(httpHeader.serializedName);
        }
      }
    }

    let sdkResponseType = sdkMethod.response.type;
    if (sdkMethod.response.sseMetadata) {
      const streamType = sdkMethod.response.streamMetadata?.streamType;
      if (!streamType) {
        throw new AdapterError(
          "InternalError",
          `missing SSE stream type for method ${method.name}`,
          sdkMethod.__raw?.node,
        );
      }
      const unionType = this.ta.getSseUnionType(streamType);
      respEnv.result = new go.SseResult("Stream", this.ta.getSSEReader(unionType));
      respEnv.result.docs.summary = streamType.summary;
      respEnv.result.docs.description = streamType.doc;

      const fieldNames = new Set(["Stream"]);
      for (const header of respEnv.headers) {
        const baseName = header.fieldName === "Stream" ? "StreamHeader" : header.fieldName;
        let fieldName = baseName;
        for (let suffix = 1; fieldNames.has(fieldName); suffix++) {
          fieldName = `${baseName}${suffix}`;
        }
        header.fieldName = fieldName;
        fieldNames.add(fieldName);
      }
      return {
        respEnv: respEnv,
        respHeaders: pageableRespHeadersMap,
      };
    }

    // since HEAD requests don't return a type, we must check this before checking sdkResponseType
    if (
      method.httpMethod === "head" &&
      (helpers.hasDecorator("@responseAsBool", sdkMethod.decorators) ||
        this.ta.ctx.emitContext.options["head-as-boolean"] === true)
    ) {
      respEnv.result = new go.HeadAsBooleanResult("Success");
      respEnv.result.docs.summary = "Success indicates if the operation succeeded or failed.";
      // NOTE: tcgc models a boolean response type for us. however, we use the presence of
      // a response type as a predicate to mean "this operation returns a modeled response"
      // which would send us down an incorrect code path. so we clear it here instead.
      sdkResponseType = undefined;
    }

    if (!sdkResponseType) {
      if (literalContentTypeHeader) {
        respEnv.headers.push(literalContentTypeHeader);
      }
      // method doesn't return a type, so we're done
      return {
        respEnv: respEnv,
        respHeaders: pageableRespHeadersMap,
      };
    }

    if (sdkResponseType.kind === "nullable" && !sdkResponseType.external) {
      // unwrap the nullable type, this will only happen for operations whose response body is T | null.
      // a nullable with an external alternate type is handled as an external type below.
      sdkResponseType = sdkResponseType.type;
    }

    // the response body is optional when some success responses have no body (e.g. a 200 with a body or a 204 without one).
    // this is only meaningful for models as all other response types are already nil-able in the response envelope.
    const isOptionalBody = sdkMethod.kind === "basic" && sdkMethod.response.optional === true;

    // for paged methods, tcgc models the method response type as an Array<T>.
    // however, we want the synthesized paged response envelope as that's what Go returns.
    if (sdkMethod.kind === "lropaging" || sdkMethod.kind === "paging") {
      // grab the paged response envelope type from the operation responses
      sdkResponseType =
        sdkMethod.kind === "lropaging"
          ? sdkMethod.lroMetadata.finalResponse?.result
          : sdkMethod.operation.responses[0].type;

      if (!sdkResponseType) {
        throw new AdapterError(
          "InternalError",
          `paged method ${method.name} has no synthesized response type`,
          sdkMethod.__raw?.node,
        );
      } else if (sdkResponseType.kind !== "model") {
        throw new AdapterError(
          "UnsupportedTsp",
          `paged method ${method.name} synthesized response type has unexpected kind ${sdkResponseType.kind}`,
          sdkMethod.__raw?.node,
        );
      }
    }

    // we have a response type, determine the content type
    let contentType: go.BodyFormat | undefined;
    if (sdkMethod.kind === "lro" || sdkMethod.kind === "lropaging") {
      // we can't grovel through the operation responses for LROs as some of them
      // return only headers, thus have no content type. while it's highly likely
      // to only ever be JSON, this will be broken for LROs that return text/plain
      // or a binary response. the former seems unlikely, the latter though...??
      // TODO: https://github.com/Azure/typespec-azure/issues/535
      contentType = "JSON";
    } else if (
      (sdkResponseType.kind === "bytes" && sdkResponseType.encode === "bytes") ||
      (sdkResponseType.kind === "model" && helpers.isHttpFileType(sdkResponseType))
    ) {
      // bytes type with bytes encoding, or a TypeSpec.Http.File type, indicates a streaming binary response
      contentType = "binary";
    } else if (sdkResponseType.kind === "union" && !sdkResponseType.external) {
      // this is a multi-response operation, we assume the content-type to be JSON
      contentType = "JSON";
    } else {
      for (const httpResp of sdkMethod.operation.responses) {
        if (
          !httpResp.type ||
          !httpResp.defaultContentType ||
          httpResp.type.kind !== sdkResponseType.kind
        ) {
          continue;
        }
        contentType = this.adaptContentType(httpResp.defaultContentType);
        break;
      }
    }

    if (!contentType) {
      throw new AdapterError(
        "InternalError",
        `didn't find HTTP response for kind ${sdkResponseType.kind} in method ${method.name}`,
        sdkResponseType.__raw?.node,
      );
    }

    if (contentType === "binary") {
      if (literalContentTypeHeader) {
        respEnv.headers.push(literalContentTypeHeader);
      }
      respEnv.result = new go.BinaryResult("Body");
      respEnv.result.docs.summary = "Body contains the streaming response.";
      return {
        respEnv: respEnv,
        respHeaders: pageableRespHeadersMap,
      };
    } else if (sdkResponseType.external) {
      if (contentType !== "JSON" && contentType !== "XML") {
        throw new AdapterError(
          "UnsupportedTsp",
          `unexpected content type ${contentType} for external type ${sdkResponseType.external.identity}`,
          sdkResponseType.__raw?.node,
        );
      }
      // external types are returned in a named field as embedding them would
      // promote their methods (e.g. MarshalJSON) onto the response envelope.
      const externalType = this.ta.getExternalType(
        sdkResponseType.external,
        sdkResponseType.__raw?.node,
      );
      respEnv.result = new go.MonomorphicResult(
        externalType.name,
        contentType,
        this.ta.getPtrType(externalType),
      );
      respEnv.result.docs.summary = sdkResponseType.summary;
      respEnv.result.docs.description = sdkResponseType.doc;
    } else if (sdkResponseType.kind === "model") {
      let modelType: go.Model | go.PolymorphicModel | undefined;
      const modelName = helpers.getEffectiveName(sdkResponseType).toUpperCase();
      for (const model of this.ta.getPkg().models) {
        if (model.name.toUpperCase() === modelName) {
          modelType = model;
          break;
        }
      }
      if (!modelType) {
        throw new AdapterError(
          "InternalError",
          `didn't find model type name ${sdkResponseType.name} for response envelope ${respEnv.name}`,
          sdkResponseType.__raw?.node,
        );
      }
      if (modelType.kind === "polymorphicModel") {
        // For polymorphic models, check if we can find a concrete type that matches the discriminator value
        // If no concrete type is found, create a PolymorphicResult that uses the interface type
        // else use the concrete type as the result type
        const concreteType = modelType.interface.possibleTypes.find(
          (t) => t.discriminatorValue?.literal === modelType.discriminatorValue?.literal,
        );
        if (concreteType === undefined) {
          respEnv.result = new go.PolymorphicResult(modelType.interface);
        }
      }
      if (respEnv.result === undefined) {
        if (contentType !== "JSON" && contentType !== "XML") {
          throw new AdapterError(
            "InternalError",
            `unexpected content type ${contentType} for model ${modelType.name}`,
          );
        }
        if (isOptionalBody) {
          // use a named pointer field so callers can distinguish the absence of a body
          respEnv.result = new go.MonomorphicResult(
            modelType.name,
            contentType,
            this.ta.getPtrType(modelType),
          );
        } else {
          respEnv.result = new go.ModelResult(modelType, contentType);
        }
      }
      respEnv.result.docs.summary = sdkResponseType.summary;
      respEnv.result.docs.description = sdkResponseType.doc;
      if (isOptionalBody && respEnv.result.kind === "monomorphicResult") {
        const nilDoc = `${respEnv.result.fieldName} is nil when the service returns a successful response without a body.`;
        if (!respEnv.result.docs.summary && !respEnv.result.docs.description) {
          respEnv.result.docs.summary = nilDoc;
        } else {
          respEnv.result.docs.description = respEnv.result.docs.description
            ? `${respEnv.result.docs.description}\n${nilDoc}`
            : nilDoc;
        }
      }
    } else if (sdkResponseType.kind === "union" && sdkResponseType.discriminatedOptions) {
      const type = this.ta.getWireType(sdkResponseType, false, true);
      if (type.kind !== "interface") {
        throw new AdapterError(
          "InternalError",
          `expected interface for discriminated union ${sdkResponseType.name}`,
          sdkResponseType.__raw?.node,
        );
      }
      respEnv.result = new go.PolymorphicResult(type);
      respEnv.result.docs.summary = sdkResponseType.summary;
      respEnv.result.docs.description = sdkResponseType.doc;
    } else if (sdkResponseType.kind === "union") {
      // multi-response
      const resultTypes: Record<number, go.WireType> = {};
      const possibleTypes = new Set<string>();
      for (const resp of sdkMethod.operation.responses) {
        if (!resp.type) {
          // mix of typed and untyped responses, we skip
          // the status codes that don't return a type
          continue;
        }

        const respType = this.ta.getWireType(resp.type, false, true);
        possibleTypes.add(go.getTypeDeclaration(respType, method.receiver.type.pkg));

        if (isHttpStatusCodeRange(resp.statusCodes)) {
          for (let code = resp.statusCodes.start; code <= resp.statusCodes.end; ++code) {
            resultTypes[code] = respType;
          }
        } else {
          resultTypes[resp.statusCodes] = respType;
        }
      }
      respEnv.result = new go.AnyResult("Value", contentType, resultTypes);
      respEnv.result.docs.summary = `Possible types are ${[...possibleTypes].sort().join(", ")}`;
    } else {
      const resultType = this.ta.getWireType(sdkResponseType, false, false);

      if (go.isMonomorphicResultType(resultType)) {
        let fieldName: string | undefined;
        let xmlWrapper: string | undefined;
        if (contentType === "XML" && sdkResponseType.kind === "array") {
          // this is for compat with legacy behavior
          fieldName = sdkResponseType.name;
          const elementType = go.unwrapPtr((<go.Slice>resultType).itemType);
          const elementTypeXmlName = go.hasXMLName(elementType);
          xmlWrapper =
            elementTypeXmlName ?? go.getTypeDeclaration(elementType, method.receiver.type.pkg);
        }

        if (!fieldName) {
          fieldName = this.recursiveTypeName(sdkResponseType, false);
        }

        // the monomorphicResponseFieldName decorator always wins when present
        const customName = helpers.getClientOption<string>(
          "monomorphicResponseFieldName",
          sdkMethod,
          this.ta.ctx.program,
        );
        if (customName) {
          fieldName = customName;
        }

        respEnv.result = new go.MonomorphicResult(
          fieldName,
          contentType,
          helpers.isPtrType(resultType) ? this.ta.getPtrType(resultType) : resultType,
        );
        respEnv.result.xmlWrapper = xmlWrapper;
      } else {
        throw new AdapterError(
          "InternalError",
          `invalid monomorphic result type ${resultType.kind}`,
          sdkResponseType.__raw?.node,
        );
      }
    }

    return {
      respEnv: respEnv,
      respHeaders: pageableRespHeadersMap,
    };
  }

  /**
   * creates the monomorphic response field name based on its type.
   *
   * for unknown, use Interface or RawJSON if setting is enabled
   * for basic type, map of basic type, map of UDTs, enum, use Value
   * for array of basic type, array of UDTs, use xxxArray
   *
   * @param type the type for which to create a name
   * @param fromArray indicates if there was recursion from a parent array
   * @returns the name
   */
  private recursiveTypeName(type: tcgc.SdkType, fromArray: boolean): string {
    if (!fromArray) {
      switch (type.kind) {
        case "array":
          return `${this.recursiveTypeName(type.valueType, true)}Array`;
        case "nullable":
          return this.recursiveTypeName(type.type, false);
        case "unknown":
          return this.ta.codeModel.options["rawjson-as-bytes"] ? "RawJSON" : "Interface";
        default:
          return "Value";
      }
    }

    switch (type.kind) {
      case "array":
        return `${this.recursiveTypeName(type.valueType, true)}Array`;
      case "boolean":
        return "Bool";
      case "bytes":
        return "ByteArray";
      case "enum":
      case "model":
      case "union":
        return helpers.getEffectiveName(type);
      case "utcDateTime":
      case "offsetDateTime":
        return "Time";
      case "decimal":
      case "decimal128":
        return "Float64";
      case "dict":
        return `MapOf${this.recursiveTypeName(type.valueType, fromArray)}`;
      case "float32":
      case "float64":
      case "int16":
      case "int32":
      case "int64":
      case "int8":
        return capitalize(type.kind);
      case "nullable":
        return this.recursiveTypeName(type.type, fromArray);
      case "duration":
      case "string":
      case "url":
        return "String";
      case "unknown":
        return this.ta.codeModel.options["rawjson-as-bytes"] ? "RawJSON" : "Interface";
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${type.kind} for monomorphic response`,
          type.__raw?.node,
        );
    }
  }

  private adaptParameterGroup(paramGroup: go.ParameterGroup): go.Struct {
    const structType = new go.Struct(this.ta.getPkg(), paramGroup.groupName);
    structType.docs = paramGroup.docs;
    for (const param of paramGroup.params) {
      if (go.isLiteralParameter(param.style)) {
        continue;
      }
      const field = new go.StructField(param.name, param.type);
      field.docs = param.docs;
      structType.fields.push(field);
    }
    return structType;
  }

  /**
   * Flattens a query object into scalar parameters sharing URI-template expansion metadata.
   * Places required members in a named argument group and optional members in method options;
   * an optional query object makes all its members optional. Literals are serialized internally.
   */
  private adaptQueryParameterGroup(
    model: tcgc.SdkModelType,
    name: string,
    required: boolean,
    optionalGroup: go.ParameterGroup | undefined,
    queryParameter: string,
    explode: boolean,
  ): Array<go.QueryScalarParameter> {
    const groupName = helpers.getEffectiveName(model);
    const group = new go.ParameterGroup(this.ta.getPkg(), name, groupName, true, "method");
    group.docs.summary = model.summary;
    group.docs.description = model.doc;
    const expansion: go.QueryExpansion = { queryParameter, explode };
    const params = new Array<go.QueryScalarParameter>();
    const { props, addlProps } = helpers.aggregateProperties(this.ta.ctx, model);
    if (addlProps || helpers.isPolymorphicRoot(model) || model.discriminatorValue) {
      throw new AdapterError(
        "UnsupportedTsp",
        "query objects cannot contain additional properties or polymorphism",
        model.__raw?.node,
      );
    }
    for (const prop of props) {
      const propType = prop.type.kind === "nullable" ? prop.type.type : prop.type;
      if (propType.kind === "array") {
        throw new AdapterError(
          "UnsupportedTsp",
          "query objects cannot contain array-valued fields",
          prop.__raw?.node,
        );
      }
      const type = this.adaptPathQueryType(prop.type);
      rejectExternalType(prop.type, `query parameter field ${prop.name}`, prop.__raw?.node);
      const style = this.adaptParameterStyle(required ? prop : { ...prop, optional: true });
      const byVal = go.isRequiredParameter(style) || go.isLiteralParameter(style);
      const fieldName = helpers.getEffectiveName(prop);
      const serializedName = prop.serializationOptions.json?.name ?? prop.serializedName;
      let param: go.QueryScalarParameter;
      if (
        type.kind === "constant" ||
        type.kind === "encodedBytes" ||
        type.kind === "literal" ||
        type.kind === "scalar" ||
        type.kind === "string" ||
        type.kind === "time"
      ) {
        param = new go.QueryScalarParameter(
          fieldName,
          serializedName,
          true,
          !byVal && helpers.isPtrType(type) ? this.ta.getPtrType(type) : type,
          style,
          "method",
        );
      } else {
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported query object field type ${prop.type.kind}`,
          prop.__raw?.node,
        );
      }
      param.queryExpansion = expansion;
      param.docs.summary = prop.summary;
      param.docs.description = prop.doc;
      params.push(param);
      if (go.isLiteralParameter(style)) {
        continue;
      }
      if (byVal) {
        param.group = group;
        group.params.push(param);
      } else {
        if (!optionalGroup) {
          throw new AdapterError(
            "InternalError",
            `optional query parameter ${prop.name} has no optional parameter group`,
            prop.__raw?.node,
          );
        }
        param.group = optionalGroup;
        optionalGroup.params.push(param);
      }
    }
    if (group.params.length > 0 && !this.parameterGroups.has(groupName)) {
      this.parameterGroups.set(groupName, group);
    }
    return params;
  }

  private adaptHeaderScalarType(sdkType: tcgc.SdkType, forParam: boolean): go.HeaderScalarWireType {
    // It would be ideal to force the ETag type for the known ETag headers per the RFC.
    // However, doing so introduces too many breaking changes (if-match and if-none-match).
    // TODO: If we decide to force ETag types by header name in the future,
    // update adaptHeaderScalarType to receive the header name and dispatch
    // to this.ta.getETagType() for ETag-related headers.

    // for header params, we never pass the element type by pointer
    const type = this.ta.getWireType(sdkType, forParam, false);
    if (go.isHeaderScalarType(type)) {
      return type;
    }
    throw new AdapterError(
      "InternalError",
      `unexpected header scalar parameter type ${type.kind}`,
      sdkType.__raw?.node,
    );
  }

  private adaptPathQueryType(sdkType: tcgc.SdkType): Exclude<go.WireType, go.Ptr> {
    const collectionType = sdkType.kind === "nullable" ? sdkType.type : sdkType;
    if (
      (collectionType.kind === "array" || collectionType.kind === "dict") &&
      collectionType.valueType.kind === "nullable"
    ) {
      throw new AdapterError(
        "UnsupportedTsp",
        "nullable entries in path/query collections are not supported",
        sdkType.__raw?.node,
      );
    }
    return this.ta.getWireType(sdkType, true, false, undefined, true);
  }

  private adaptParameterStyle(param: ParameterStyleInfo): go.ParameterStyle {
    // NOTE: must check for constant type first as it will also set clientDefaultValue
    if (param.type.kind === "constant") {
      if (param.optional) {
        return "flag";
      }
      return "literal";
    } else if (param.clientDefaultValue) {
      let adaptedType: go.LiteralType;
      if (param.isApiVersionParam) {
        // we force the API version param type to a string
        // so it matches the ClientOptions.APIVersion type
        adaptedType = this.ta.getStringType();
      } else {
        const adaptedWireType = this.ta.getWireType(param.type, false, false);
        if (!go.isLiteralValueType(adaptedWireType)) {
          throw new AdapterError(
            "InternalError",
            `unexpected client side default kind ${adaptedWireType.kind} for parameter ${param.name}`,
            param.__raw?.node,
          );
        }
        adaptedType = adaptedWireType;
      }
      return new go.ClientSideDefault(
        this.ta.getLiteral(
          adaptedType,
          param.clientDefaultValue,
          helpers.isExtensibleEnum(param.type),
        ),
      );
    } else if (param.optional) {
      return "optional";
    } else {
      return "required";
    }
  }

  private adaptHttpOperationExamples(
    sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
    method: go.MethodType,
    paramMapping: Map<tcgc.SdkHttpParameter, Array<go.MethodParameter>>,
  ) {
    if (sdkMethod.operation.examples && sdkMethod.access !== "internal") {
      for (const example of sdkMethod.operation.examples) {
        try {
          const goExample = new go.MethodExample(
            example.name,
            { summary: example.doc },
            example.filePath,
          );
          for (const param of example.parameters) {
            if (param.parameter.isApiVersionParam && param.parameter.clientDefaultValue) {
              // skip the api-version param as it's not a formal parameter
              continue;
            } else if (param.parameter.type.kind === "constant") {
              // if the param's type is a constant then it's embedded
              // in the code and not a formal parameter so skip it
              continue;
            }
            const goParams = paramMapping.get(param.parameter);
            if (!goParams) {
              throw new AdapterError(
                "InternalError",
                `can not find go param for example param ${param.parameter.name}`,
              );
            }
            if (
              goParams.length > 1 ||
              (go.isQueryParameter(goParams[0]) && goParams[0].queryExpansion)
            ) {
              // spread case
              for (const goParam of goParams) {
                if (go.isLiteralParameter(goParam.style)) {
                  continue;
                }
                const isQueryMember = go.isQueryParameter(goParam) && goParam.queryExpansion;
                if (isQueryMember && param.value.kind === "null") {
                  continue;
                }
                const modelExample = <tcgc.SdkModelExampleValue>param.value;
                const key = go.isQueryParameter(goParam)
                  ? goParam.queryParameter
                  : goParam.kind === "multipartFormBodyParam"
                    ? getMultipartPartExampleKey(modelExample.type, goParam.partName)
                    : (<go.PartialBodyParameter>goParam).serializedName;
                const propertyValue = modelExample.value[key];
                if (
                  propertyValue === undefined &&
                  (isQueryMember || !go.isRequiredParameter(goParam.style))
                ) {
                  // the example omits this optional value
                  continue;
                }
                const paramExample = new go.ParameterExample(
                  goParam,
                  this.adaptExampleType(propertyValue, goParam.type),
                );
                if (goParam.group && goParam.group === method.optionalParamsGroup) {
                  goExample.optionalParamsGroup.push(paramExample);
                } else {
                  goExample.parameters.push(paramExample);
                }
              }
            } else {
              // skip literal parameters as they're set internally when composing the request
              if (go.isLiteralParameter(goParams[0].style)) {
                continue;
              }
              const paramExample = new go.ParameterExample(
                goParams[0],
                this.adaptExampleType(param.value, goParams[0]?.type),
              );
              if (goParams[0]?.group && goParams[0].group === method.optionalParamsGroup) {
                goExample.optionalParamsGroup.push(paramExample);
              } else {
                goExample.parameters.push(paramExample);
              }
            }
          }
          // only handle 200 response
          const response = example.responses.find((v) => {
            return v.statusCode === 200;
          });
          if (response) {
            goExample.responseEnvelope = new go.ResponseEnvelopeExample(method.returns);
            // skip adding headers for LROs as they aren't useful on the response envelope
            if (!go.isLROMethod(method)) {
              for (const header of response.headers) {
                const goHeader = method.returns.headers.find(
                  (h) => h.headerName === header.header.serializedName,
                );
                if (!goHeader) {
                  // headers that were intentionally omitted from the response envelope (for
                  // example literal content-type headers on non-binary responses) won't have
                  // a matching go header. skip them here so example mapping stays in sync
                  // with envelope construction.
                  if (
                    helpers.isOmittedResponseHeader(
                      header.header,
                      sdkMethod,
                      this.ta.ctx.program,
                      this.ta.codeModel.options,
                    )
                  ) {
                    continue;
                  }
                  throw new AdapterError(
                    "InternalError",
                    `can not find go header for example header ${header.header.serializedName}`,
                  );
                }
                goExample.responseEnvelope.headers.push(
                  new go.ResponseHeaderExample(
                    goHeader,
                    this.adaptExampleType(header.value, goHeader.type),
                  ),
                );
              }
            }
            // there are some problems with LROs at present which can cause the result
            // to be undefined even though the operation returns a response.
            // TODO: https://github.com/Azure/typespec-azure/issues/1688
            if (response.bodyValue && method.returns.result) {
              switch (method.returns.result.kind) {
                case "anyResult":
                  // use the response type for 200 response
                  goExample.responseEnvelope.result = this.adaptExampleType(
                    response.bodyValue,
                    method.returns.result.httpStatusCodeType[200],
                  );
                  break;
                case "binaryResult":
                  goExample.responseEnvelope.result = this.adaptExampleType(
                    response.bodyValue,
                    new go.Scalar("byte", false),
                  );
                  break;
                case "modelResult":
                case "monomorphicResult":
                case "polymorphicResult":
                  goExample.responseEnvelope.result = this.adaptExampleType(
                    response.bodyValue,
                    method.returns.result.type,
                  );
                  break;
              }
            }
          }
          method.examples.push(goExample);
        } catch (error) {
          if (error instanceof ExternalTypeExampleError) {
            // the emitter doesn't know how to construct values of external types
            const omitted = new go.MethodExample(
              example.name,
              { summary: example.doc },
              example.filePath,
            );
            omitted.omittedReason = `it contains a value for external type ${error.identity}`;
            method.examples.push(omitted);
            this.ta.ctx.program.reportDiagnostic({
              code: "UnsupportedExample",
              severity: "warning",
              message: `example '${example.name}' for method ${this.getFullyQualifiedMethodName(method)} was omitted as ${omitted.omittedReason} (example file: '${example.filePath}')`,
              target: sdkMethod.__raw?.node ?? NoTarget,
            });
            continue;
          }
          // Only added try-catch block to output error message and example file path
          if (error instanceof AdapterError) {
            throw new AdapterError(
              error.code,
              `${error.message} (example file: '${example.filePath}')`,
            );
          }
          throw error;
        }
      }
    }
  }

  private adaptExampleType(
    exampleType: tcgc.SdkExampleValue | RawExampleValue,
    goType: go.WireType,
  ): Exclude<go.ExampleType, go.TokenCredentialExample> {
    goType = go.unwrapPtr(goType);
    if (goType.kind === "externalType") {
      throw new ExternalTypeExampleError(`${goType.importPath}.${goType.name}`);
    }
    if (exampleType.kind === "union") {
      if (!exampleType.type.discriminatedOptions || goType.kind !== "interface") {
        throw new AdapterError("UnsupportedTsp", "unsupported example type kind union");
      }
      // TCGC leaves union examples as raw JSON rather than recursively typed values.
      exampleType = { kind: "raw", value: exampleType.value };
    }
    let value = exampleType.value;
    if (exampleType.kind === "raw" && typeof value === "string") {
      const scalar = goType.kind === "literal" ? goType.type : goType;
      if (scalar.kind === "scalar" || scalar.kind === "constant") {
        if (scalar.type === "bool") {
          const boolean = value.trim().toLowerCase();
          if (boolean !== "true" && boolean !== "false") {
            throw new AdapterError("UnsupportedTsp", `cannot map example value '${value}' to bool`);
          }
          value = boolean === "true";
        } else if (scalar.type !== "string" && scalar.type !== "byte") {
          const number = Number(value);
          if (value.trim() === "" || !Number.isFinite(number)) {
            throw new AdapterError(
              "UnsupportedTsp",
              `cannot map example value '${value}' to ${scalar.type}`,
            );
          }
          value = number;
        }
      }
    }
    if (exampleType.kind === "null" || (exampleType.kind === "raw" && value === null)) {
      return new go.NullExample(goType);
    }
    switch (goType.kind) {
      case "any":
        if (exampleType.kind === "unknown" || exampleType.kind === "raw") {
          return new go.AnyExample(value);
        }
        break;
      case "constant":
      case "encodedBytes":
      case "etag":
      case "literal":
      case "readSeekCloser":
      case "scalar":
      case "string":
      case "time":
        if (
          (exampleType.kind === "string" || exampleType.kind === "raw") &&
          typeof value === "string"
        ) {
          return new go.StringExample(value, goType);
        }
        if (
          (exampleType.kind === "number" || exampleType.kind === "raw") &&
          typeof value === "number" &&
          (goType.kind === "constant" ||
            goType.kind === "literal" ||
            goType.kind === "scalar" ||
            goType.kind === "time")
        ) {
          return new go.NumberExample(value, goType);
        }
        if (
          (exampleType.kind === "boolean" || exampleType.kind === "raw") &&
          typeof value === "boolean" &&
          (goType.kind === "constant" || goType.kind === "literal" || goType.kind === "scalar")
        ) {
          return new go.BooleanExample(value, goType);
        }
        break;
      case "slice":
        if ((exampleType.kind === "array" || exampleType.kind === "raw") && Array.isArray(value)) {
          const items =
            exampleType.kind === "array"
              ? exampleType.value
              : value.map((value: unknown): RawExampleValue => ({ kind: "raw", value }));
          const ret = new go.ArrayExample(goType);
          for (const item of items) {
            ret.value.push(this.adaptExampleType(item, goType.itemType));
          }
          return ret;
        }
        break;
      case "map":
      case "interface":
      case "model":
      case "polymorphicModel":
        if (
          (exampleType.kind === "raw" ||
            (exampleType.kind === "dict" && goType.kind === "map") ||
            (exampleType.kind === "model" && goType.kind !== "map")) &&
          typeof value === "object" &&
          value !== null &&
          !Array.isArray(value)
        ) {
          const entries =
            exampleType.kind === "raw"
              ? Object.entries(value).map(([key, value]): [string, RawExampleValue] => [
                  key,
                  { kind: "raw", value },
                ])
              : Object.entries(exampleType.value);
          if (goType.kind === "map") {
            const ret = new go.DictionaryExample(goType);
            for (const [key, item] of entries) {
              ret.value[key] = this.adaptExampleType(item, goType.itemType);
            }
            return ret;
          }
          let concreteType: go.Model | go.PolymorphicModel | undefined;
          if (goType.kind === "interface") {
            const tag =
              exampleType.kind === "model"
                ? exampleType.type.discriminatorValue
                : entries.find(([key]) => key === goType.discriminatorField)?.[1].value;
            concreteType = goType.possibleTypes.find((t) => {
              const literal = t.discriminatorValue;
              return (
                literal &&
                (literal.type.kind === "constant"
                  ? (<go.ConstantValue>literal.literal).value
                  : literal.literal) === tag
              );
            });
            if (concreteType === undefined) {
              // can't find the sub type of a discriminated type, fallback to the base type
              concreteType = goType.rootType;
            }
            if (concreteType === undefined && exampleType.kind === "raw") {
              throw new AdapterError(
                "UnsupportedTsp",
                `unrecognized discriminator value ${String(tag)} in example for ${goType.name}`,
              );
            }
          } else {
            concreteType = goType;
          }
          if (concreteType === undefined) {
            throw new AdapterError(
              "InternalError",
              `can not find concrete type for example type ${exampleType.kind === "model" ? exampleType.type.name : goType.name}`,
            );
          }
          const ret = new go.StructExample(concreteType);
          const additionalProperties: Array<[string, tcgc.SdkExampleValue | RawExampleValue]> =
            exampleType.kind === "model"
              ? Object.entries(exampleType.additionalPropertiesValue ?? {})
              : [];
          for (const [k, v] of entries) {
            const field = concreteType.fields.find((f) => f.serializedName === k);
            if (!field) {
              if (exampleType.kind === "raw") {
                additionalProperties.push([k, v]);
                continue;
              }
              throw new AdapterError(
                "InternalError",
                `field with serializedName '${k}' not found in model '${concreteType.name}'.`,
              );
            }
            ret.value[field.name] = this.adaptExampleType(v, field.type);
          }
          for (const [k, v] of additionalProperties) {
            const field = concreteType.fields.find(go.isAdditionalProperties);
            if (!field) {
              if (exampleType.kind === "raw") {
                throw new AdapterError(
                  "UnsupportedTsp",
                  `field ${k} not found in example model ${concreteType.name}`,
                );
              }
              throw new AdapterError(
                "InternalError",
                `additional properties field not found in model '${concreteType.name}'.`,
              );
            }
            ret.additionalProperties ??= {};
            ret.additionalProperties[k] = this.adaptExampleType(v, field.type.itemType);
          }
          return ret;
        }
        break;
    }
    if (exampleType.kind === "raw") {
      throw new AdapterError("UnsupportedTsp", `cannot map example value to type ${goType.kind}`);
    }
    throw new AdapterError(
      "InternalError",
      `can not map go type into example type ${exampleType.kind}`,
    );
  }
}

interface RawExampleValue {
  kind: "raw";
  value: unknown;
}

interface HttpStatusCodeRange {
  start: number;
  end: number;
}

/** thrown when an example contains a value for an external type, which the emitter can't construct */
class ExternalTypeExampleError extends Error {
  constructor(readonly identity: string) {
    super(`example contains a value for external type ${identity}`);
  }
}

function isHttpStatusCodeRange(
  statusCode: HttpStatusCodeRange | number,
): statusCode is HttpStatusCodeRange {
  return (<HttpStatusCodeRange>statusCode).start !== undefined;
}

/** returns a key that uniquely identifies the target cloud configuration */
function getServiceConfigurationTargetKey(target: go.ServiceConfigurationTarget): string {
  return target.kind === "wellKnown"
    ? `wellKnown:${target.cloudName}`
    : `custom:${target.exportedVarName}`;
}

/**
 * renames the method's formal parameters as required so their names are unique within the
 * method's public signature. the receiver, ctx, and the identifiers the method body can
 * reference (azcore packages, generated helpers, and the package's declarations) are reserved
 * (the Go standard library packages are already reserved words). the package's types have
 * been adapted before its methods so its declarations are known. names the generator introduces
 * elsewhere (e.g. the request handler's nextLink param or the fake server's named results)
 * yield to the parameters. names are suffixed with Param, Param1, ... and the optional
 * parameters group yields to all other parameters (options, opts, opts1, ...).
 *
 * @param method the method whose parameter names to make unique
 * @param pkg the package that contains the method
 */
function ensureUniqueSignatureNames(method: go.MethodType, pkg: go.PackageContent): void {
  const used = new Set<string>([
    method.receiver.name,
    "ctx",
    ...AzcorePackageNames,
    ...GeneratedHelperNames,
    ...go.getPackageSymbols(pkg),
  ]);

  const renamable = new Array<go.MethodParameter>();
  const groups = new Array<go.ParameterGroup>();
  for (const param of method.parameters) {
    if (param.location === "client") {
      // accessed through the receiver
      continue;
    } else if (param.group) {
      // accessed through the group
      if (param.group !== method.optionalParamsGroup && !groups.includes(param.group)) {
        groups.push(param.group);
      }
    } else if (param.type.kind === "literal") {
      // not a formal parameter
      continue;
    } else {
      renamable.push(param);
    }
  }

  const allocate = (name: string): string => {
    if (used.has(name)) {
      const baseName = name;
      name = `${baseName}Param`;
      for (let suffix = 1; used.has(name); ++suffix) {
        name = `${baseName}Param${suffix}`;
      }
    }
    used.add(name);
    return name;
  };

  for (const param of renamable) {
    param.name = allocate(param.name);
  }
  // groups are per method (only their types are shared) so renaming one doesn't affect other methods
  for (const group of groups) {
    group.name = allocate(group.name);
  }

  let optionsName = "options";
  if (used.has(optionsName)) {
    optionsName = "opts";
    for (let suffix = 1; used.has(optionsName); ++suffix) {
      optionsName = `opts${suffix}`;
    }
  }
  method.optionalParamsGroup.name = optionsName;
}

/** fields of the generated client options type, including those promoted from the embedded azcore.ClientOptions */
const reservedClientOptionsFields = new Set<string>([
  "ClientOptions",
  "APIVersion",
  "Cloud",
  "InsecureAllowCredentialWithHTTP",
  "Logging",
  "Retry",
  "Telemetry",
  "TracingProvider",
  "Transport",
  "PerCallPolicies",
  "PerRetryPolicies",
]);

/**
 * locates the leading `{name}` placeholder in `endpoint.serverUrl` and returns
 * its index in `endpoint.templateArguments` along with any trailing suffix after `/`.
 * returns `undefined` when `serverUrl` does not start with a template parameter segment.
 */
function findLeadingEndpointPlaceholder(
  endpoint: tcgc.SdkEndpointType,
): { index: number; suffix: string } | undefined {
  // templateArguments preserves parameter declaration order, not URL order,
  // so match the leading placeholder by name rather than assuming index 0.
  const match = /^\{([^/{}]+)\}(?:\/(.*))?$/.exec(endpoint.serverUrl);
  if (!match) {
    return undefined;
  }
  const [, leadingName, suffix = ""] = match;
  const index = endpoint.templateArguments.findIndex((arg) => arg.serializedName === leadingName);
  return index === -1 ? undefined : { index, suffix };
}

/** returns true if a placeholder's style in a configuration matches the specified parameter style */
function areBindingStylesEqual(
  bindingStyle: go.CloudEndpointParameterBinding["style"],
  style: go.ParameterStyle,
): boolean {
  if (go.isClientSideDefault(bindingStyle) && go.isClientSideDefault(style)) {
    // literals are cached by value, so identical defaults share the same instance
    return bindingStyle.defaultValue === style.defaultValue;
  }
  return bindingStyle === style;
}

/** returns true if both bindings share the same supplemental path and substitute the same parameters with the same styles */
function areCloudEndpointBindingsEqual(
  a: go.CloudEndpointBindings,
  b: go.CloudEndpointBindings,
): boolean {
  return (
    a.supplementalPath === b.supplementalPath &&
    a.parameters.length === b.parameters.length &&
    a.parameters.every((aParam) =>
      b.parameters.some(
        (bParam) =>
          aParam.parameter === bParam.parameter &&
          aParam.uriPathSegment === bParam.uriPathSegment &&
          areBindingStylesEqual(aParam.style, bParam.style),
      ),
    )
  );
}

/**
 * returns the model's properties including those inherited from its base models, base-most first.
 * a property overridden by a derived model is only included once, from the most derived model.
 * overrides are matched on the declared TypeSpec name as the client name can differ (e.g. @clientName).
 *
 * @param model the model whose properties to return
 * @returns the properties
 */
function getPropertiesWithInherited(model: tcgc.SdkModelType): Array<tcgc.SdkModelPropertyType> {
  const getKey = (prop: tcgc.SdkModelPropertyType) => prop.__raw?.name ?? prop.name;
  const seen = new Set<string>();
  const levels = new Array<Array<tcgc.SdkModelPropertyType>>();
  for (let current: tcgc.SdkModelType | undefined = model; current; current = current.baseModel) {
    levels.unshift(current.properties.filter((prop) => !seen.has(getKey(prop))));
    current.properties.forEach((prop) => seen.add(getKey(prop)));
  }
  return levels.flat();
}

/**
 * throws an UnsupportedTsp error if the type, or its element type, has an external alternate type.
 * values in headers, paths, and queries are formatted as strings, which isn't possible for an
 * arbitrary external type.
 *
 * @param sdkType the type to check
 * @param usage describes where the type is used (e.g. query parameter foo)
 * @param target the usage site to use for diagnostics
 */
function rejectExternalType(
  sdkType: tcgc.SdkType,
  usage: string,
  target: DiagnosticTarget | undefined,
): void {
  let type = sdkType;
  while (type.kind === "nullable" || type.kind === "array" || type.kind === "dict") {
    if (type.external) {
      break;
    }
    type = type.kind === "nullable" ? type.type : type.valueType;
  }
  if (type.external) {
    throw new AdapterError(
      "UnsupportedTsp",
      `external type ${type.external.identity} is not supported for ${usage}`,
      target ?? type.__raw?.node,
    );
  }
}

/**
 * collects the client API version params from the operations in the client hierarchy
 *
 * @param sdkClient the client whose hierarchy to inspect
 * @returns the API version params
 */
function collectAPIVersionParams(
  sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
): Array<tcgc.SdkHeaderParameter | tcgc.SdkPathParameter | tcgc.SdkQueryParameter> {
  const apiVersionParams = new Array<
    tcgc.SdkHeaderParameter | tcgc.SdkPathParameter | tcgc.SdkQueryParameter
  >();
  const recursiveCollect = (client: tcgc.SdkClientType<tcgc.SdkHttpOperation>): void => {
    for (const sdkMethod of client.methods) {
      for (const opParam of sdkMethod.operation.parameters) {
        if (
          opParam.isApiVersionParam &&
          opParam.onClient &&
          (opParam.kind === "header" || opParam.kind === "path" || opParam.kind === "query")
        ) {
          apiVersionParams.push(opParam);
        }
      }
    }
    for (const child of client.children ?? []) {
      recursiveCollect(child);
    }
  };
  recursiveCollect(sdkClient);
  return apiVersionParams;
}

/**
 * returns the kind of value computed at runtime for the specified header or
 * undefined if the header's value isn't computed by the generated code.
 * these are the OASIS repeatable requests headers which the SDK sets.
 *
 * @param header the header parameter to inspect
 * @returns the runtime value kind or undefined
 */
function getRuntimeHeaderValue(header: tcgc.SdkHeaderParameter): go.RuntimeValueKind | undefined {
  switch (header.serializedName.toLowerCase()) {
    case "repeatability-first-sent":
      return "now";
    case "repeatability-request-id":
      return "uuid";
    default:
      return undefined;
  }
}

/** contains the common set of param info needed to adapt the parameter's style */
interface ParameterStyleInfo {
  __raw?: ModelProperty;
  clientDefaultValue?: unknown;
  isApiVersionParam: boolean;
  name: string;
  optional: boolean;
  type: tcgc.SdkType;
}

/**
 * maps tcgc scalar header/query method params to their adapted Go type.
 * this is used when creating certain pageable method strategies.
 */
type ParamsMapForPageable = Map<
  tcgc.SdkMethodParameter,
  Array<go.HeaderScalarParameter | go.QueryParameter>
>;

/**
 * maps tcgc scalar response headers to their adapted Go type.
 * this is used when creating certain pageable method strategies.
 */
type RespHeadersMapForPageable = Map<tcgc.SdkServiceResponseHeader, go.HeaderScalarResponse>;

/**
 * returns true if the provided body parameter is multipart
 *
 * @param body the body param to check
 * @returns true if body is multipart
 */
function isMultipartBodyType(type: tcgc.SdkType): type is tcgc.SdkModelType {
  // multipart body params are always a model type.
  // note that it's legal for models to have zero
  // properties, so they would never be multipart.
  if (type.kind !== "model" || type.properties.length === 0) {
    return false;
  }

  // check for multipart serialization options.
  // it's never just some of the properties, i.e.
  // either they all have it or none of them do
  for (const prop of type.properties) {
    if (!prop.serializationOptions.multipart) {
      return false;
    }
  }
  return true;
}

/**
 * returns the key tcgc uses for the specified multipart part in a model example.
 * tcgc keys examples by the property's name, not its multipart part name.
 *
 * @param bodyType the multipart body model
 * @param partName the multipart part name
 * @returns the example key for the part
 */
function getMultipartPartExampleKey(bodyType: tcgc.SdkModelType, partName: string): string {
  const prop = bodyType.properties.find(
    (p) => (p.serializationOptions.multipart?.name ?? p.serializedName) === partName,
  );
  if (!prop) {
    throw new AdapterError(
      "InternalError",
      `didn't find multipart part ${partName} for example`,
      bodyType.__raw?.node,
    );
  }
  // matches how tcgc's getSdkModelExample keys property examples
  return prop.serializationOptions.json?.name ?? prop.__raw?.name ?? prop.name;
}
