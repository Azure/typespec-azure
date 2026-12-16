import { isTemplateDeclarationOrInstance, type Operation } from "@typespec/compiler";
import type { HttpOperation, HttpVerb } from "@typespec/http";
import type { ArmOperationKind } from "../../operations.js";

export interface ArmRoutePair {
  type: string;
  name: string;
}

export interface ArmRoute {
  /** Provider namespace segment as written in the route. */
  provider: string;
  /** Normalized route before the last `/providers/` segment. */
  scope: string;
  pairs: ArmRoutePair[];
  trailingType?: string;
  /** `undefined` when the route ends at the provider namespace. */
  shape: "instance" | "collection" | undefined;
}

export interface ParseArmRouteOptions {
  /** Treat `{x}` as a name only when `x` is a path parameter of the operation. */
  requireDeclaredPathParameters?: boolean;
  /** Accept a literal name segment, such as a singleton name. */
  isAllowedLiteralName?: (
    type: string,
    name: string,
    route: Pick<ArmRoute, "provider" | "scope" | "pairs">,
  ) => boolean;
  /** Drop a literal query string from the route; defaults to `true`. */
  ignoreQuery?: boolean;
}

const parameterSegment = /^\{[^{}]+\}$/;

function isLiteral(segment: string): boolean {
  return !/[{}]/.test(segment);
}

function splitRoute(path: string, ignoreQuery = true): string[] {
  return (ignoreQuery ? path.split("?")[0] : path).split("/").filter(Boolean);
}

function normalizeSegments(segments: string[], isParameter: (segment: string) => boolean): string {
  return segments.map((segment) => (isParameter(segment) ? "{}" : segment.toLowerCase())).join("/");
}

/** Lower-case a route, replace `{param}` segments with `{}` and drop any query string. */
export function normalizeArmRoute(path: string): string {
  return normalizeSegments(splitRoute(path), (segment) => parameterSegment.test(segment));
}

/**
 * Split an operation route at its last `/providers/<namespace>/` into alternating resource type
 * and name segments, returning `undefined` when the route does not have that structure.
 */
export function parseArmRoute(
  httpOperation: HttpOperation,
  options: ParseArmRouteOptions = {},
): ArmRoute | undefined {
  const declared = options.requireDeclaredPathParameters
    ? new Set(
        httpOperation.parameters.parameters
          .filter((parameter) => parameter.type === "path")
          .map((parameter) => parameter.name),
      )
    : undefined;
  const isParameter = (segment: string) =>
    parameterSegment.test(segment) && (declared?.has(segment.slice(1, -1)) ?? true);
  const segments = splitRoute(httpOperation.path, options.ignoreQuery);
  const providerIndex = segments.findLastIndex((segment) => segment.toLowerCase() === "providers");
  const provider = segments[providerIndex + 1];
  if (providerIndex < 0 || provider === undefined || !isLiteral(provider)) return undefined;
  const scope = normalizeSegments(segments.slice(0, providerIndex), isParameter);
  const suffix = segments.slice(providerIndex + 2);
  const pairs: ArmRoutePair[] = [];
  for (let i = 0; i + 1 < suffix.length; i += 2) {
    const [type, name] = [suffix[i], suffix[i + 1]];
    if (!isLiteral(type)) return undefined;
    if (
      !isParameter(name) &&
      !(isLiteral(name) && options.isAllowedLiteralName?.(type, name, { provider, scope, pairs }))
    ) {
      return undefined;
    }
    pairs.push({ type, name });
  }
  const trailingType = suffix.length % 2 === 0 ? undefined : suffix.at(-1)!;
  if (trailingType !== undefined && !isLiteral(trailingType)) return undefined;
  return {
    provider,
    scope,
    pairs,
    trailingType,
    shape: suffix.length === 0 ? undefined : trailingType === undefined ? "instance" : "collection",
  };
}

/**
 * Infer the resource operation kind implied by an HTTP verb on a parsed route.
 * A collection GET is a list and a collection POST below a resource is an action, unless
 * `collectionIsKnownType` says whether the trailing segment is a known resource type.
 */
export function inferResourceOperationKind(
  verb: HttpVerb,
  route: ArmRoute,
  options: { collectionIsKnownType?: boolean } = {},
): ArmOperationKind | undefined {
  switch (route.shape) {
    case "collection": {
      const isType = options.collectionIsKnownType ?? true;
      if (verb === "get" && isType) return "list";
      if (verb === "post" && route.pairs.length > 0 && !isType) return "action";
      return undefined;
    }
    case "instance":
      switch (verb) {
        case "get":
          return "read";
        case "put":
          return "createOrUpdate";
        case "patch":
          return "update";
        case "delete":
          return "delete";
        case "head":
          return "checkExistence";
        default:
          return undefined;
      }
    default:
      return undefined;
  }
}

/** Whether an operation, or its interface, is a template declaration or template instance. */
export function isTemplateOperation(operation: Operation): boolean {
  return (
    isTemplateDeclarationOrInstance(operation) ||
    (operation.interface !== undefined && isTemplateDeclarationOrInstance(operation.interface))
  );
}
