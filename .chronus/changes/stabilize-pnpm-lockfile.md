---
changeKind: internal
packages: []
---

Upgrade to `pnpm` 12 and automatically deduplicate `pnpm-lock.yaml` when dependencies change, with a CI check to prevent duplicate versions from accumulating after merges. Invoke Chronus with `pnpm run change` to avoid pnpm's new built-in `change` command.
