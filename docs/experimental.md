# Experimental settings

Opt-in server options documented here are **not** covered by the same stability guarantees as the rest of the docs. They may change behavior, graduate to stable configuration, or be removed without a major release.

**Stable docs:**
- [Usage guide](./usage.md) — default tools, resources, and client configuration
- [Development reference](./development.md) — CLI and programmatic API for supported options

## How experimental options work

- **CLI**: `--experimental-<kebab-name>` (for example, `--experimental-lorem-ipsum`)
- **Programmatic**: `experimental<CamelName>` on the object passed to `start()` (for example, `experimentalLoremIpsum: true`)
- **Startup**: The server logs a warning when any registered experimental option is enabled

Using an experimental flag without the `experimental` prefix (CLI or programmatic) is ignored.

## Lifecycle

1. **Experimental** — documented only on this page; behavior may change between releases.
2. **Graduating** — when a flag loses its experimental prefix in code, its documentation moves to [usage](./usage.md) or [development](./development.md) in the same change; remove it from the index below.
3. **Removed** — when a flag fails to graduate, delete the row and section here; stable docs should not need updates.

## Index

| Internal name | CLI flag | Programmatic option | Value type |
|---------------|----------|---------------------|------------|
| ---           | ---      | ---                 | ---        |

---

Currently, there are no experimental options.
