import { ReadableStream } from 'node:stream/web';
import { fetchGet } from '../server.fetchGet';

describe('fetchGet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it('should attempt to fetch a URL', async () => {
    const mockResponse = {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: {
        get: (name: string) => {
          if (name === 'content-type') {
            return 'text/plain';
          }

          return null;
        }
      },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('fetched content'));
          controller.close();
        }
      })
    };

    (global.fetch as jest.Mock).mockResolvedValue(mockResponse);

    const result = await fetchGet('https://patternfly.org/doc.md');

    expect(global.fetch).toHaveBeenCalledWith(
      'https://patternfly.org/doc.md',
      expect.objectContaining({
        method: 'GET'
      })
    );
    expect(result).toMatchObject({ data: 'fetched content' });
  });

  it('should handle non-OK responses', async () => {
    const mockResponse = {
      ok: false,
      status: 404,
      statusText: 'Not Found',
      headers: {
        get: () => null
      }
    };

    (global.fetch as jest.Mock).mockResolvedValue(mockResponse);

    await expect(fetchGet('https://patternfly.org/missing.md'))
      .rejects
      .toThrow('404 Not Found');
  });

  it('should have memo property', () => {
    expect(fetchGet.memo).toBeDefined();
  });
});
