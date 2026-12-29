import { readFile } from 'node:fs/promises';
import { setFile, readLocalFileFunction, resolveLocalPathFunction } from '../server.file';
import { DEFAULT_OPTIONS } from '../options.defaults';

// Mock dependencies
jest.mock('node:fs/promises');

const mockReadFile = readFile as jest.MockedFunction<typeof readFile>;

describe('setFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should expose read and resolve methods', () => {
    const fileInstance = setFile();

    expect(typeof fileInstance.read).toBe('function');
    expect(typeof fileInstance.resolve).toBe('function');
  });

  it('should read a file using setFile().read', async () => {
    mockReadFile.mockResolvedValue('file content');

    const result = await setFile().read('/path/to/file.md');

    expect(mockReadFile).toHaveBeenCalledWith('/path/to/file.md', 'utf-8');
    expect(result).toBe('file content');
  });

  it('should resolve a path using setFile(options).resolve', () => {
    const result = setFile({ ...DEFAULT_OPTIONS, contextPath: '/app/project' }).resolve('readme.md');

    expect(result).toBe('/app/project/readme.md');
  });
});

describe('readLocalFileFunction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should attempt to read a file from disk', async () => {
    mockReadFile.mockResolvedValue('file content');

    const result = await readLocalFileFunction('/path/to/file.md');

    expect(mockReadFile).toHaveBeenCalledWith('/path/to/file.md', 'utf-8');
    expect(result).toBe('file content');
  });

  it('should have memo property', () => {
    expect(readLocalFileFunction.memo).toBeDefined();
  });
});

describe('resolveLocalPathFunction', () => {
  it.each([
    {
      description: 'basic',
      path: 'lorem-ipsum.md'
    },
    {
      description: 'url, http',
      path: 'http://example.com/dolor-sit.md'
    },
    {
      description: 'url, https',
      path: 'https://example.com/dolor-sit.md'
    },
    {
      description: 'url, file',
      path: 'file://someDirectory/dolor-sit.md'
    },
    {
      description: 'documentation slug',
      path: 'documentation:guidelines/README.md'
    },
    {
      description: 'relative path with valid navigation',
      path: './subdir/../file.md'
    }
  ])('should return a consistent path, $description', ({ path }) => {
    const result = resolveLocalPathFunction(path, undefined, { ...DEFAULT_OPTIONS, contextPath: '/app/project', docsPaths: ['/app/project/documentation'] });

    expect(result).toMatchSnapshot();
  });

  it.each([
    {
      description: 'sibling directory traversal attempt',
      path: '../patternfly-mcp-secret/config.json',
      shouldThrow: 'Access denied'
    },
    {
      description: 'absolute path outside base',
      path: '/etc/passwd',
      shouldThrow: 'Access denied'
    },
    {
      description: 'documentation traversal attempt',
      path: 'documentation:../../etc/passwd',
      shouldThrow: 'Access denied'
    },
    {
      description: 'path matching prefix but not boundary',
      path: '../project-sibling/file.txt',
      shouldThrow: 'Access denied'
    }
  ])('should return a consistent path or throw, $description', ({ path, shouldThrow }) => {
    expect(() => resolveLocalPathFunction(path, undefined, { ...DEFAULT_OPTIONS, contextPath: '/app/project', docsPaths: ['/app/project/documentation'] })).toThrow(shouldThrow);
  });
});
