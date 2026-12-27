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

| Internal name           | CLI flag                                  | Programmatic option                            | Value type                       |
|-------------------------|-------------------------------------------|------------------------------------------------|----------------------------------|
| `cacheDb` (`isCacheDb`) | `--experimental-cache-db [optional path]` | `experimentalIsCacheDb`, `experimentalCacheDb` | `boolean`, `{ dbPath?: string }` |

---

## cacheDb

Enables SQLite-backed caching (in-memory or disk-backed) for remote network documentation requests. When configured with a file or directory path, cold server starts hydrate from local storage to reduce outbound network requests and improve response times.

> **Requirement**: SQLite caching (`--experimental-cache-db`) requires **Node.js version 24 or higher** (`node:sqlite`). Running with this option on Node.js < 24 will fail startup with a version requirement error.

### Use cases

| Use case                                           | Configuration                                                      | Behavior                                                                                                                                                                                            |
|----------------------------------------------------|--------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **All-day desktop workflow** (screen locks)        | `--experimental-cache-db` (defaults to `:memory:`)                 | In-memory SQLite cache. Best for users who leave their IDE and MCP server process running throughout the workday. Screen locks and idle sessions preserve cache hits without writing files to disk. |
| **Cross-session persistence** (reboots & restarts) | `--experimental-cache-db <path>` (e.g. `~/.cache/patternfly-mcp/`) | File-backed SQLite cache (`pfmcp.db`). Best for users who routinely restart client tools, reboot their machines, or want warm caches across completely separate sessions.                           |
| **Container & CI environments**                    | `--experimental-cache-db /cache/` with volume mount                | Preserves cache database across container restarts and updates using a mounted volume (e.g., `-v pfmcp-cache:/cache:Z`).                                                                            |

### CLI

Use the `--experimental-cache-db` flag to enable in-memory storage **OR** to enable and provide an optional path pointing to a directory or a specific database file:

```bash
# 1. Boolean flag (in-memory cache, non-persistent across restarts)
npx -y @patternfly/patternfly-mcp@latest --experimental-cache-db

# 2. Path to directory (persistent cache, auto-creates pfmcp.db within directory)
npx -y @patternfly/patternfly-mcp@latest --experimental-cache-db ~/.cache/patternfly-mcp/

# 3. Path with database filename (persistent cache to an explicit file)
npx -y @patternfly/patternfly-mcp@latest --experimental-cache-db ~/.cache/patternfly-mcp/custom-cache.db
```

> **Note on `:memory:`**: If `--experimental-cache-db` is passed without a path argument, it defaults to `:memory:`. In-memory mode utilizes SQLite caching for the active session and will **not** persist cached data once the server process terminates. Specify a file or directory path for cross-session persistence.

### Programmatic

Set `experimentalIsCacheDb: true` to enable SQLite caching, and optionally pass `experimentalCacheDb` with `dbPath`:

```typescript
import { start } from '@patternfly/patternfly-mcp';

// Enable with defaults (in-memory SQLite cache)
const server = await start({
  experimentalIsCacheDb: true
});

// Enable with custom persistent database path and options
const server = await start({
  experimentalIsCacheDb: true,
  experimentalCacheDb: {
    dbPath: '/Users/username/.cache/patternfly-mcp/pfmcp.db'
  }
});
```

#### Options

| Option                       | Type      | Default      | Description                                                                                                                                                                                                                               |
|------------------------------|-----------|--------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `experimentalIsCacheDb`      | `boolean` | `false`      | Enable SQLite caching. Must be a boolean.                                                                                                                                                                                                 |
| `experimentalCacheDb.dbPath` | `string`  | `':memory:'` | Filesystem path to the database or `':memory:'`. Whitespace is trimmed; an empty value falls back to `':memory:'`. When a directory path is provided (ending in `/` or resolving to an existing folder), `pfmcp.db` is created inside it. |

#### Corrupt database recovery

On startup the server verifies the cache database (`PRAGMA quick_check`, foreign keys, and a scan for unexpected triggers or views). If the file at `dbPath` is a SQLite database that fails these checks, it is quarantined and regenerated:

```text
<dbPath>.corrupt.<timestamp>.<pid>
<dbPath>-wal.corrupt.<timestamp>.<pid>   (if present)
<dbPath>-shm.corrupt.<timestamp>.<pid>   (if present)
```

> **Note**: The cache database only stores dynamically generated, non-identifiable public documentation data. Quarantined files are kept only as a precaution and can be safely deleted.

##### Recovery and troubleshooting

- **Corrupt database quarantined**: No action is required; the server regenerates the cache automatically. You can delete the `.corrupt.*` files, or rename them back and restart if quarantined in error (if still corrupt, the database will be regenerated again).
- **Non-SQLite file at `dbPath`**: If `dbPath` points to an existing non-database file (such as a text file), startup stops and leaves the file untouched. Update `dbPath` to point to a directory or valid database path and restart.

### MCP Client Configuration

```json
{
  "mcpServers": {
    "patternfly-mcp": {
      "command": "npx",
      "args": [
        "-y",
        "@patternfly/patternfly-mcp@latest",
        "--experimental-cache-db",
        "/Users/username/.cache/patternfly-mcp/pfmcp.db"
      ]
    }
  }
}
```
