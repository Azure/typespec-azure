---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Support unions with multiple slice variants whose elements are JSON objects (e.g. `string | TextContentItem[] | RefusalContentItem[]`). The first element of the array is matched like an object variant (e.g. by its discriminator value) to choose the variant.
