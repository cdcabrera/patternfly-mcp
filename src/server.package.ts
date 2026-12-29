import { accessSync } from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import semver, { type SemVer } from 'semver';
import { isPath, isUrl } from './server.helpers';

/**
 * Match a dependency version against a list of supported versions.
 *
 * @note
 * - Ignore URLs
 * - Attempt to ignore paths, and aliases (:/.). and avoid `isPath` since semver
 *     versions could be considered a valid path.
 *
 * @param value - The dependency semver version string to match
 * @param supportedVersions - An array of supported semver version strings
 * @param options - Options object
 * @param options.sep - Optional path separator. Defaults to `sep` from `path`.
 * @returns A matched SemVer object containing a version string or `undefined` if no match is found.
 */
const matchPackageVersion = (value: string | undefined, supportedVersions: string[] = [], { sep: separator = sep } = {}) => {
  if (
    supportedVersions.length === 0 ||
    typeof value !== 'string' ||
    !value.trim() ||
    value.includes(separator) ||
    value.startsWith('.') ||
    (value.includes('>') && value.includes('<') && !value.includes('=')) ||
    isUrl(value)
  ) {
    return undefined;
  }

  const updatedSupportedVersions = supportedVersions.map(version => semver.coerce(version)).filter(Boolean) as SemVer[];
  const updatedValue = semver.maxSatisfying(updatedSupportedVersions, value);

  if (updatedValue) {
    return updatedValue;
  }

  return undefined;
};

/**
 * Find the nearest package.json by walking up the directory tree.
 *
 * @note Path lookup behavior has nuance when using relative paths. See unit tests for examples.
 * - Relative made-up directories to the working directory will return the closest match.
 * - Absolute starting paths with relative working directories will return the closest match.
 *
 * @note There is subtle behavior around using async `access` and looping. We ended up moving towards
 * `accessSync` when combined with the loop because it kept returning false positives. You can alter
 * it as-is back to async and witness the unit tests fail. If it is moved back to async, it
 * should be thoroughly tested.
 *
 * @note The traversal loop condition `while (currentDir !== root)` deliberately stops before
 * inspecting the filesystem root directory (e.g. `/package.json` or `C:\package.json`).
 * Because this function resolves consumer project dependencies from CLI/npx working directories
 * (`process.cwd()`), inspecting the filesystem root is a hypothetical boundary condition
 * and is currently unnecessary in general project workflows.
 *
 * @param startPath - Directory to start searching from
 * @param options - Options object
 * @param options.resolvedPath - Set to `true` to return the absolute path, or `false` to return the relative path. Defaults to `true`.
 * @returns The resolved/relative path to the nearest package.json, or `undefined` if none is found.
 */
const findNearestPackageJson = (startPath: string, { resolvedPath = true } = {}) => {
  if (typeof startPath !== 'string' || isUrl(startPath) || !isPath(startPath, { isStrict: false })) {
    return undefined;
  }

  let currentDir = startPath.trim();
  const { root } = parse(currentDir);

  while (currentDir !== root) {
    const pkgPath = join(currentDir, 'package.json');

    try {
      accessSync(pkgPath);

      return resolvedPath ? resolve(pkgPath) : pkgPath;
    } catch {
      currentDir = dirname(currentDir);
    }
  }

  return undefined;
};

export {
  findNearestPackageJson,
  matchPackageVersion
};
