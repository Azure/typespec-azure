---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Add support for `@alternateType` with external types. Types with an external alternate type are referenced from their Go module instead of being generated. The `identity` must be in the format `<import path>.<type name>` (e.g. `github.com/paulmach/go.geojson.Feature`); `minVersion` is ignored as `go mod tidy` adds the latest version of the module. External types aren't supported in header, path, or query parameters or as union variants, and examples containing external types are omitted with a warning.
