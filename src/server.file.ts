import { readFile } from 'node:fs/promises';
import { isAbsolute, normalize, resolve, sep } from 'node:path';
import { getOptions } from './options.context';
import { DEFAULT_OPTIONS } from './options.defaults';
import { memo } from './server.caching';
import { isUrl } from './server.helpers';

/**
 * Instance returned by `setFile`.
 * Parallel to `SetFetchInstance` in `server.fetch.ts`.
 */
interface SetFileInstance {
  read: (filePath: string) => Promise<string>;
  resolve: (path: string, settings?: { sep?: string }) => string;
}

/**
 * Create a file handler instance scoped to the provided options.
 *
 * @param [options] - Configuration options. Defaults to `getOptions()`.
 * @returns A `SetFileInstance` with `read` and `resolve` methods.
 */
const setFile = (options = getOptions()): SetFileInstance => {
  const { contextPath, docsPaths, docsPathSlug } = options;

  /**
   * Read a local file and return its contents as a string.
   *
   * @param filePath - Path to the file.
   * @returns File contents as a string.
   */
  const executeRead = async (filePath: string): Promise<string> =>
    await readFile(filePath, 'utf-8');

  /**
   * Resolve a local path against a base directory.
   * Ensures the resolved path stays within the intended base for security.
   *
   * @param path - Path to resolve.
   * @param [settings] - Settings object.
   * @param [settings.sep] - Optional path separator. Defaults to `sep` from `path`.
   * @returns Resolved path string.
   */
  const executeResolve = (path: string, { sep: separator = sep }: { sep?: string } = {}): string => {
    // Safety check: Ensure the path is within the allowed directory
    const confirmThenReturnResolvedBase = (base: string, resolved: string) => {
      const normalizedBase = normalize(base);
      const refinedBase = normalizedBase.endsWith(separator) ? normalizedBase : `${normalizedBase}${separator}`;

      if (!resolved.startsWith(refinedBase) && resolved !== normalizedBase) {
        throw new Error(`Access denied: path ${path} is outside of allowed directory ${base}`);
      }

      return resolved;
    };

    if (path.startsWith(docsPathSlug)) {
      const subPath = path.slice(docsPathSlug.length);
      const failedBasePaths = [];

      for (const base of docsPaths) {
        const resolved = resolve(base, subPath);

        try {
          return confirmThenReturnResolvedBase(base, resolved);
        } catch {
          failedBasePaths.push(base);
        }
      }
      throw new Error(`Access denied: path ${path} does not match any allowed documentation directories ${failedBasePaths.join(', ')}`);
    }

    if (isUrl(path)) {
      return path;
    }

    const resolved = isAbsolute(path) ? normalize(path) : resolve(contextPath, path);

    return confirmThenReturnResolvedBase(contextPath, resolved);
  };

  return {
    read: (filePath: string) => executeRead(filePath),
    resolve: (path: string, settings?: { sep?: string }) => executeResolve(path, settings)
  };
};

/**
 * Read a local file and return its contents as a string.
 * Parallel to `fetchGet` in `server.fetchGet.ts`.
 *
 * @param filePath - Path to the file to be read.
 * @param [options] - Configuration options.
 * @returns The file contents as a string.
 */
const readLocalFileFunction = async (filePath: string, options = getOptions()) =>
  await setFile(options).read(filePath);

/**
 * Memoized version of readLocalFileFunction. Use default memo options.
 */
readLocalFileFunction.memo = memo(readLocalFileFunction, DEFAULT_OPTIONS.resourceMemoOptions.readFile);

/**
 * Resolve a local path against a base directory.
 * Ensures the resolved path stays within the intended base for security.
 *
 * @param path - Path to resolve. If it's relative, it will be resolved against the base directory.
 * @param [settings] - Optional settings object.
 * @param [settings.sep] - Optional path separator. Defaults to `sep` from `path`.
 * @param [options] - Options
 * @returns Resolved file or URL path.
 *
 * @throws {Error} - Throws an error if the resolved path is invalid or outside the allowed base directory.
 */
const resolveLocalPathFunction = (path: string, settings: { sep?: string } = {}, options = getOptions()) =>
  setFile(options).resolve(path, settings);

export {
  setFile,
  readLocalFileFunction,
  resolveLocalPathFunction,
  type SetFileInstance
};
