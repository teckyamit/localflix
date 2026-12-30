import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { portableClient, checkPaths } = createRequire(import.meta.url)(
  '../scripts/portable-paths.cjs'
);

describe('packaging privacy', () => {
  const home = 'C:\\Users\\sample-account';
  const work = home + '\\Desktop\\project';
  const linked = home + '\\linked';
  it('relocates both Prisma client origins and keeps engine and schema references', () => {
    const source = JSON.stringify({
      output: linked + '\\node_modules\\@prisma\\client',
      sourceFilePath: work + '\\prisma\\schema.prisma',
      relativePath: '../../../../AppData/Local/private/work/prisma',
      engine:
        '../../../../Desktop/project/node_modules/.prisma/client/query_engine-windows.dll.node',
    });
    const result = portableClient(source, [work, linked]);
    expect(() => checkPaths(result, home)).not.toThrow();
    expect(result).not.toMatch(/sample-account|Desktop|private|AppData/);
    expect(JSON.parse(result)).toEqual({
      output: '.\\node_modules\\@prisma\\client',
      sourceFilePath: '.\\prisma\\schema.prisma',
      relativePath: '../../../prisma',
      engine: 'node_modules/.prisma/client/query_engine-windows.dll.node',
    });
  });
  it('rejects Windows, forward-slash and JSON-escaped profile paths in archive bytes', () => {
    for (const file of [work, work.replaceAll('\\', '/'), JSON.stringify(work)]) {
      expect(() => checkPaths(Buffer.from(file), home)).toThrow(/Personal build path/);
    }
  });
});
