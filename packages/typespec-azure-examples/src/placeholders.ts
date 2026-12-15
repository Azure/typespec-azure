export const API_VERSION_PLACEHOLDER = "{api-version}";

// Consume escaped braces before recognizing a placeholder, without re-scanning the decoded text.
export const PLACEHOLDER_TOKEN = /\{\{|\}\}|\{[A-Za-z0-9._-]+\}/g;
