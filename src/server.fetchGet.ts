import { FetchError, type FetchResponse, setFetch, setFetchMemo } from './server.fetch';
import { getDbOptions, getOptions } from './options.context';

/**
 * Generic GET request. Creates a fresh single-flight `setFetch` instance per call.
 *
 * @note Minor guard against unexpected binary content. Currently, binary content
 * is unsupported. See {@link XhrFetchOptions}
 *
 * @param url - URL to fetch.
 * @param [settings] - Optional fetch RequestInit settings.
 * @param [options] - Configuration options.
 * @returns Resolves with the full FetchResponse.
 */
const fetchGet = async (
  url: string,
  settings?: RequestInit,
  options = getOptions()
): Promise<FetchResponse & { text: string }> => {
  const { type, data, ...response } = await setFetch(options).get(url, settings);

  if (type === 'binary') {
    throw new FetchError({ message: `Cannot return binary content (${url}).` });
  }

  const parseText = () =>
    (typeof data === 'string' ? data : JSON.stringify(data));

  return {
    ...response,
    type,
    data,
    text: parseText()
  };
};

/**
 * Memoized generic GET request.
 *
 * @note Calling `setFetchMemo` at module load works because `index.ts` calls `setOptions()`
 * before dynamically importing `./server`, ensuring `getOptions()` already has runtime options.
 *
 * @param url
 * @param settings
 * @param options
 */
fetchGet.memo = (url: string, settings?: RequestInit, options = getOptions()) => {
  const dbOptions = getDbOptions();
  const setFetchGet = setFetchMemo.memo('fetch_get', fetchGet, options, dbOptions);

  return setFetchGet(url, settings, options);
};

export {
  fetchGet
};
