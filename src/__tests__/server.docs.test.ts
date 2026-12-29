import {
  processDocsFunction,
  promiseQueue,
  loadFileFetch
} from '../server.docs';
import { readLocalFileFunction } from '../server.file';
import { fetchGet } from '../server.fetchGet';
import { runWithOptions } from '../options.context';
import { DEFAULT_OPTIONS } from '../options.defaults';

describe('loadFileFetch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    {
      description: 'with local file',
      pathUrl: 'dolor-sit.md',
      expectedIsFetch: false
    },
    {
      description: 'with remote URL',
      pathUrl: 'https://example.com/remote.md',
      expectedIsFetch: true
    },
    {
      description: 'with documentation slug',
      pathUrl: 'documentation:guidelines/README.md',
      expectedIsFetch: false
    }
  ])('should attempt to load a file or fetch, $description', async ({ pathUrl, expectedIsFetch }) => {
    const mockFetchCall = jest.fn().mockResolvedValue({ text: 'content' }) as any;
    const mockReadCall = jest.fn().mockResolvedValue('content') as any;

    readLocalFileFunction.memo = mockReadCall;
    fetchGet.memo = mockFetchCall;

    const result = await runWithOptions({ ...DEFAULT_OPTIONS, docsPaths: ['/app/project/documentation'], contextPath: '/app/project' }, () => loadFileFetch(pathUrl));

    expect(mockFetchCall).toHaveBeenCalledTimes(expectedIsFetch ? 1 : 0);
    expect(mockReadCall).toHaveBeenCalledTimes(expectedIsFetch ? 0 : 1);
    expect(result).toEqual({
      content: 'content',
      path: expect.any(String),
      resolvedPath: expect.any(String)
    });
  });

  it.each([
    {
      description: 'with baseUrl and local file',
      pathUrl: 'dolor-sit.md',
      baseUrl: 'http://localhost:8080',
      expectedFetchUrl: 'http://localhost:8080/app/project/dolor-sit.md'
    },
    {
      description: 'with baseUrl and remote URL',
      pathUrl: 'https://example.com/remote.md',
      baseUrl: 'http://localhost:8080',
      expectedFetchUrl: 'http://localhost:8080/https://example.com/remote.md'
    },
    {
      description: 'with baseUrl already prefixed',
      pathUrl: 'http://localhost:8080/README.md',
      baseUrl: 'http://localhost:8080',
      expectedFetchUrl: 'http://localhost:8080/README.md'
    },
    {
      description: 'without baseUrl and remote URL',
      pathUrl: 'https://example.com/remote.md',
      baseUrl: '',
      expectedFetchUrl: 'https://example.com/remote.md'
    }
  ])('should redirect to fixtureUrl or fetch in test mode, $description', async ({ pathUrl, baseUrl, expectedFetchUrl }) => {
    const mockFetchCall = jest.fn().mockResolvedValue({ text: 'mocked content' }) as any;
    const mockReadCall = jest.fn().mockResolvedValue('local content') as any;

    readLocalFileFunction.memo = mockReadCall;
    fetchGet.memo = mockFetchCall;

    const result = await loadFileFetch(pathUrl, {
      ...DEFAULT_OPTIONS,
      contextPath: '/app/project',
      mode: 'test',
      modeOptions: { test: { baseUrl } }
    });

    expect(mockFetchCall).toHaveBeenCalledWith(expectedFetchUrl);
    expect(mockReadCall).not.toHaveBeenCalled();
    expect(result).toEqual({
      content: 'mocked content',
      path: pathUrl,
      resolvedPath: pathUrl
    });
  });

  it('should throw in test mode for local paths when baseUrl is not configured', async () => {
    await expect(
      loadFileFetch('dolor-sit.md', {
        ...DEFAULT_OPTIONS,
        contextPath: '/app/project',
        mode: 'test',
        modeOptions: { test: { baseUrl: '' } }
      })
    ).rejects.toThrow('cannot be accessed in test mode');
  });
});

describe('promiseQueue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should execute promises in order', async () => {
    readLocalFileFunction.memo = jest.fn().mockImplementation(path => Promise.resolve(path)) as any;
    fetchGet.memo = jest.fn().mockImplementation(url => Promise.reject(url)) as any;

    const pathUrlQueue = ['dolor-sit.md', 'https://example.com/remote.md', 'lorem-ipsum.md'];

    await expect(promiseQueue(pathUrlQueue, { limit: 1 })).resolves.toMatchSnapshot('allSettled');
  });
});

describe('processDocsFunction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    {
      description: 'files and URLS',
      inputs: [
        'local-file.md',
        'https://example.com/remote.md'
      ],
      fileMemoHits: 1,
      fetchMemoHits: 1
    },
    {
      description: 'duplicate files and URLS',
      inputs: [
        'file.md',
        'file.md',
        'file.md',
        'https://example.com/remote.md',
        'https://example.com/remote.md'
      ],
      fileMemoHits: 1,
      fetchMemoHits: 1
    },
    {
      description: 'filter empty strings with varied input',
      inputs: [
        { doc: 'file.md' },
        'file.md',
        '',
        '   ',
        'file2.md'
      ],
      fileMemoHits: 2
    },
    {
      description: 'de-duplicate with first metadata',
      inputs: [
        { doc: 'file.md', lorem: 'ipsum' },
        { doc: 'file.md', dolor: 'sit' }
      ],
      fileMemoHits: 1
    },
    {
      description: 'metadata passthrough',
      inputs: [
        { doc: 'file.md', lorem: 'ispum', dolor: 'sit' }
      ],
      fileMemoHits: 1
    }
  ])('should process local and remote inputs, $description', async ({ inputs, fileMemoHits = 0, fetchMemoHits = 0 }) => {
    readLocalFileFunction.memo = jest.fn().mockResolvedValue('local file content') as any;
    fetchGet.memo = jest.fn().mockResolvedValue({ text: 'fetched content' }) as any;

    const result = await processDocsFunction(inputs, { loadLimit: 10 });

    expect(result).toMatchSnapshot();
    expect(readLocalFileFunction.memo).toHaveBeenCalledTimes(fileMemoHits);
    expect(fetchGet.memo).toHaveBeenCalledTimes(fetchMemoHits);
  });

  it('should handle errors gracefully', async () => {
    // Mock one success and one failure
    readLocalFileFunction.memo = jest.fn()
      .mockResolvedValueOnce('success content')
      .mockRejectedValueOnce(new Error('File not found')) as any;
    fetchGet.memo = jest.fn().mockResolvedValue({ text: 'fetched content' }) as any;

    const inputs = [
      'good-file.md',
      'bad-file.md'
    ];

    const result = await processDocsFunction(inputs, { loadLimit: 10 });

    expect(result).toMatchSnapshot('errors');
  });

  it.each([
    {
      description: 'truncate input list to custom loadLimit',
      inputs: ['file1.md', 'file2.md', 'file3.md', 'file4.md'],
      settings: { loadLimit: 2 },
      expectedCount: 2,
      expectedPaths: ['file1.md', 'file2.md']
    },
    {
      description: 'handle loadLimit of 0',
      inputs: ['file1.md', 'file2.md'],
      settings: { loadLimit: 0 },
      expectedCount: 0,
      expectedPaths: []
    },
    {
      description: 'fall back to default loadLimit (100) when settings are omitted or empty',
      inputs: ['file1.md', 'file2.md'],
      settings: {},
      expectedCount: 2,
      expectedPaths: ['file1.md', 'file2.md']
    },
    {
      description: 'process items with custom concurrency and throttle options',
      inputs: ['file1.md', 'file2.md'],
      settings: { parallelLoadLimit: 1, parallelLoadThrottleMs: 10 },
      expectedCount: 2,
      expectedPaths: ['file1.md', 'file2.md']
    }
  ])('should handle custom settings: $description', async ({ inputs, settings, expectedCount, expectedPaths }) => {
    readLocalFileFunction.memo = jest.fn().mockImplementation(async (path: string) => `content of ${path}`) as any;
    fetchGet.memo = jest.fn().mockImplementation(async (url: string) => ({ text: `content of ${url}` })) as any;

    const result = await processDocsFunction(inputs, settings);

    expect(result).toHaveLength(expectedCount);
    expect(result.map(doc => doc.path)).toEqual(expectedPaths);
  });

  it('should return cached results on subsequent calls with identical settings', async () => {
    processDocsFunction.memo.clear();
    readLocalFileFunction.memo = jest.fn().mockImplementation(async (path: string) => `content of ${path}`) as any;

    const inputs = ['file1.md', 'file2.md'];
    const settings = { loadLimit: 5 };

    const firstResult = await processDocsFunction.memo(inputs, settings);
    const secondResult = await processDocsFunction.memo(inputs, { ...settings });

    expect(firstResult).toEqual(secondResult);
    expect(readLocalFileFunction.memo).toHaveBeenCalledTimes(2); // Only executed during the first invocation

    processDocsFunction.memo.clear();
  });
});
