import { usePatternFlyDocsTool } from '../tool.patternFlyDocs';
import { searchPatternFlyTool } from '../tool.searchPatternFly';
import { searchPatternFlyDocsTool } from '../tool.searchPatternFlyDocs';

describe('tool registration with --client mode', () => {
  it.each([
    {
      tool: 'searchPatternFly',
      getTool: searchPatternFlyTool,
      client: true,
      toolsOnly: true,
      expected: true
    },
    {
      tool: 'searchPatternFly',
      getTool: searchPatternFlyTool,
      client: false,
      toolsOnly: false,
      expected: true
    },
    {
      tool: 'searchPatternFly',
      getTool: searchPatternFlyTool,
      client: false,
      toolsOnly: true,
      expected: false
    },
    {
      tool: 'searchPatternFlyDocs',
      getTool: searchPatternFlyDocsTool,
      client: true,
      toolsOnly: true,
      expected: false
    },
    {
      tool: 'usePatternFlyDocs',
      getTool: usePatternFlyDocsTool,
      client: true,
      toolsOnly: true,
      expected: false
    },
    {
      tool: 'searchPatternFlyDocs',
      getTool: searchPatternFlyDocsTool,
      client: false,
      toolsOnly: true,
      expected: true
    }
  ])('$tool shouldRegister is $expected when client=$client, toolsOnly=$toolsOnly', ({ getTool, client, toolsOnly, expected }) => {
    const [, , , config] = getTool();
    const shouldRegister = config?.shouldRegister;

    expect(shouldRegister).toBeDefined();
    expect(shouldRegister?.({ client, toolsOnly } as any)).toBe(expected);
  });
});
