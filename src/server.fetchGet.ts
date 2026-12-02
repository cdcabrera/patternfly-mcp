import { FetchError, type FetchResponse, setFetch, setFetchMemo } from './server.fetch';
import { getOptions } from './options.context';

/**
 * Generic GET request. Creates a fresh single-flight `setFetch` instance per call.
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
): Promise<FetchResponse> => setFetch(options).get(url, settings);

/**
 * Memoized generic GET request.
 */
fetchGet.memo = setFetchMemo('fetch_get', fetchGet);

/**
 * Fetch text content from a URL with a guard against binary responses.
 *
 * @note Minor guard against unexpected binary content. Currently, binary content
 * is unsupported. See {@link XhrFetchOptions}
 *
 * @param url - URL to fetch.
 * @param [settings] - Optional fetch RequestInit settings.
 * @param [options] - Configuration options.
 * @returns The fetched content as a string.
 */
const fetchGetText = async (
  url: string,
  settings?: RequestInit,
  options = getOptions()
): Promise<string> => {
  const { data, type } = await fetchGet(url, settings, options);

  if (type === 'binary') {
    throw new FetchError({ message: `Cannot return binary content (${url}).` });
  }

  return typeof data === 'string' ? data : JSON.stringify(data);
};

/**
 * Memoized text GET request.
 */
fetchGetText.memo = setFetchMemo('fetch_get', fetchGetText);

export {
  fetchGet,
  fetchGetText
};
