import { getOptions } from './options.context';
import { DEFAULT_OPTIONS } from './options.defaults';
import { memo } from './server.caching';
import { fetchGet } from './server.fetchGet';
import { readLocalFileFunction, resolveLocalPathFunction } from './server.file';
import { createError, isUrl } from './server.helpers';
import { normalizeString } from './server.search';
import { delay } from './server.task';
import { formatUnknownError, log } from './logger';
import { sanitizeMessage } from './logger.helpers';

/**
 * Represents a successful document processing attempt.
 *
 * @template T - Metadata that can be returned with the processed document.
 */
type ProcessedDocSuccess<T = Record<string, unknown>> = {
  content: string;
  path: string;
  resolvedPath: string;
  isSuccess: true;
} & T;

/**
 * Represents a failed document processing attempt.
 *
 * @template T - Metadata that can be returned with the processed document.
 */
type ProcessedDocFailure<T = Record<string, unknown>> = {
  content: string;
  path: string | undefined;
  resolvedPath: string | undefined;
  isSuccess: false;
} & T;

/**
 * A processed document, either successful or failed.
 *
 * @template T - Metadata that can be returned with the processed document.
 */
type ProcessedDoc<T = Record<string, unknown>> = ProcessedDocSuccess<T> | ProcessedDocFailure<T>;

/**
 * Load a file from disk or `URL`, depending on the input type.
 *
 * @param pathOrUrl - Path or URL to load. If it's a URL, it will be fetched with `timeout` and `error` handling.
 * @param options - Options
 * @returns Resolves to an object containing the loaded content, path, and the resolved path.
 * @throws {Error} If the path cannot be accessed in the current mode. Includes `path` and `resolvedPath`
 *     properties when available.
 */
const loadFileFetch = async (pathOrUrl: string, options = getOptions()) => {
  const { mode, modeOptions } = options;
  const fixtureUrl = mode === 'test' ? modeOptions?.test?.baseUrl : undefined;
  let updatedPathOrUrl = pathOrUrl;

  try {
    updatedPathOrUrl = resolveLocalPathFunction(pathOrUrl, undefined, options);

    const resolvedPath = mode === 'test' ? pathOrUrl : updatedPathOrUrl;
    let fetchOrFileUrl = updatedPathOrUrl;

    if (mode === 'test') {
      if (isUrl(fixtureUrl) && !updatedPathOrUrl.startsWith(fixtureUrl as string)) {
        fetchOrFileUrl = `${fixtureUrl}${updatedPathOrUrl.startsWith('/') ? updatedPathOrUrl : `/${updatedPathOrUrl}`}`;
      } else if (!isUrl(updatedPathOrUrl)) {
        throw new Error(`Access denied: path ${updatedPathOrUrl} cannot be accessed in ${mode} mode`);
      }
    }

    let content: string;

    if (isUrl(fetchOrFileUrl)) {
      ({ text: content } = await fetchGet.memo(fetchOrFileUrl));
    } else {
      content = await readLocalFileFunction.memo(fetchOrFileUrl);
    }

    return { content, resolvedPath, path: pathOrUrl };
  } catch (error) {
    throw createError(error, {}, { resolvedPath: mode === 'test' ? pathOrUrl : updatedPathOrUrl, path: pathOrUrl });
  }
};

/**
 * Promise queue for `loadFileFetch`. Limit the number of concurrent promises.
 *
 * @param queue - List of paths or URLs to load
 * @param settings - Optional settings object.
 * @param settings.limit - Optional limit on the number of concurrent promises. Defaults to `5`.
 * @param settings.throttleMs - Optional throttle for requests (ms). Interrupts based on the `limit`. Defaults to `250`.
 * @returns An array of `PromiseSettledResult` objects, one for each input path or URL.
 */
const promiseQueue = async (queue: string[], { limit = 5, throttleMs = 250 } = {}) => {
  const results = [];
  const slidingQueue = new Set<Promise<unknown>>();

  for (const [index, item] of queue.entries()) {
    // Use a sliding window to limit the number of concurrent promises.
    const promise = loadFileFetch(item).finally(() => {
      slidingQueue.delete(promise);
    });

    results.push(promise);
    slidingQueue.add(promise);

    // Make sure we never have more than `limit` of promises inflight.
    if (slidingQueue.size >= limit) {
      // Silent fail if one promise fails to load, but keep processing the rest.
      await Promise.race(slidingQueue).catch((reason: unknown) => {
        log.debug(`Failed to load promise from queue: ${formatUnknownError(reason)}`);
      });
    }

    // Throttle every `limit` number of intervals
    if (throttleMs > 0 && (index + 1) % limit === 0) {
      // Minor variance for throttling, prevent sync, slightly longer or shorter.
      const randomizedMs = throttleMs * (0.9 + Math.random() * 0.2);

      await delay({ ms: randomizedMs });
    }
  }

  return Promise.allSettled(results);
};

/**
 * Normalize inputs, load all in parallel, and return per-doc results.
 *
 * @note Remember:
 * - To limit the number of docs to load to avoid OOM.
 * - Deduplication of paths happens using `normalizeString.memo`. Original paths are
 *     still used to fetch and are returned as part of the result.
 *
 * @template T - Metadata fields on `{ doc, ...metadata }` inputs, merged into each result.
 * @param inputs - List of paths or URLs to load
 * @param [settings] - Configuration options.
 * @param [settings.loadLimit] - Maximum number of docs to load.
 * @param [settings.parallelLoadLimit] - Maximum number of docs to load in parallel.
 * @param [settings.parallelLoadThrottleMs] - Throttle time in ms between parallel loads.
 * @returns An array of {@link ProcessedDoc} entries:
 *   - `content` is the loaded content string.
 *   - `path` is the original input path or URL.
 *   - `resolvedPath` is the resolved path after normalization, see {@link loadFileFetch}.
 *   - `isSuccess` is true if the doc was successfully loaded, false otherwise.
 */
const processDocsFunction = async <T extends Record<string, unknown> = Record<string, unknown>>(
  inputs: (string | ({ doc: string } & T))[],
  {
    loadLimit = 100, parallelLoadLimit = 10, parallelLoadThrottleMs = 100
  }: { loadLimit?: number; parallelLoadLimit?: number; parallelLoadThrottleMs?: number; } = {}
): Promise<ProcessedDoc<Omit<T, 'doc'>>[]> => {
  const normalizeInputs = inputs.map(input =>
    (typeof input === 'string' ? { doc: input } : input) as { doc: string } & T);

  const uniqueInputsMap = new Map<string, { doc: string } & T>();

  for (const input of normalizeInputs) {
    const trimmedDoc = input.doc.trim();

    if (trimmedDoc) {
      const normalizedPath = normalizeString.memo(trimmedDoc);

      if (!uniqueInputsMap.has(normalizedPath)) {
        uniqueInputsMap.set(normalizedPath, { ...input, doc: trimmedDoc });
      }
    }
  }

  const uniqueInputsList = Array.from(uniqueInputsMap.values()).slice(0, loadLimit);
  const list = uniqueInputsList.map(input => input.doc);

  const settled = await promiseQueue(list, { limit: parallelLoadLimit, throttleMs: parallelLoadThrottleMs });
  const docs: ProcessedDoc<Omit<T, 'doc'>>[] = [];

  settled.forEach((res, index) => {
    const originalInput = uniqueInputsList[index];

    if (!originalInput) {
      return;
    }

    const { doc: originalPath, ...metadata } = originalInput;

    if (res.status === 'fulfilled') {
      docs.push({
        ...(metadata as Omit<T, 'doc'>),
        ...res.value,
        isSuccess: true
      });

      return;
    }

    const reason: Error & { path?: string; resolvedPath?: string } = res.reason;
    const error = reason instanceof Error ? reason : undefined;
    const errorPath = error?.path || originalPath;
    const errorResolvedPath = error?.resolvedPath || undefined;
    const errorMessage = error?.message || String(reason);

    docs.push({
      ...(metadata as Omit<T, 'doc'>),
      content: `❌ Failed to load ${sanitizeMessage(errorPath)}: ${formatUnknownError(errorMessage)}`,
      path: errorPath,
      resolvedPath: errorResolvedPath,
      isSuccess: false
    });

    log.debug(`Failed to load ${errorPath} from processing: ${formatUnknownError(errorMessage)}`);
  });

  return docs;
};

/**
 * Memoized version of processDocsFunction. Use default memo options.
 */
processDocsFunction.memo = memo(processDocsFunction, DEFAULT_OPTIONS.toolMemoOptions.usePatternFlyDocs);

export {
  loadFileFetch,
  processDocsFunction,
  promiseQueue,
  type ProcessedDoc,
  type ProcessedDocSuccess,
  type ProcessedDocFailure
};
