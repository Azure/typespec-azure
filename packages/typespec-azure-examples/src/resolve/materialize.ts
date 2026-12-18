import { API_VERSION_PLACEHOLDER, PLACEHOLDER_TOKEN } from "../placeholders.js";

/** Substitute the `{api-version}` placeholder and decode escaped braces when materializing. */
export function substituteApiVersion<T>(value: T, apiVersion: string): T {
  return substitute(value, apiVersion) as T;
}

function substitute(value: unknown, apiVersion: string): unknown {
  if (typeof value === "string") {
    return value.replace(PLACEHOLDER_TOKEN, (token) => {
      if (token === API_VERSION_PLACEHOLDER) return apiVersion;
      if (token === "{{" || token === "}}") return token[0];
      return token;
    });
  }
  if (Array.isArray(value)) {
    return value.map((item) => substitute(item, apiVersion));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = substitute(item, apiVersion);
    }
    return out;
  }
  return value;
}
