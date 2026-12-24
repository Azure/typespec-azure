---
changeKind: fix
packages:
  - "@azure-tools/typespec-ts"
---

Use search links for npm (`https://www.npmjs.com/search?q=<pkg>`) and API reference documentation (`https://learn.microsoft.com/javascript/api/?term=<pkg>`) in generated `README.md` files and `package.json` `//sampleConfiguration.apiRefLink`, and preserve existing `README.md` API reference links on regeneration so unpublished packages no longer emit broken links.
