---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Support paired cloud endpoints and OAuth2 audiences from TCGC `serviceConfigurations` in generated Go cloud configuration and client constructors. Clients in the same module must now agree on the OAuth2 audience registered for each cloud; previously, conflicting `@useAuth` audiences silently used the first client's audience.
