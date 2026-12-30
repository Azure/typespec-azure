---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix unions with more than one slice variant (e.g. `string[] | VectorStore[]`), whose generated `UnmarshalJSON` had duplicate `case jsonArray:` clauses and didn't compile. A JSON array is now matched by the JSON kind of its first element, and an empty array is unmarshalled into the first slice variant. Slice variants whose elements can't be distinguished (e.g. `int32[] | float32[]`) are reported as `UnsupportedTsp`.
