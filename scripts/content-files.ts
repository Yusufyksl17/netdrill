import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { sourceFromFiles, type ContentSource } from '../src/core/content/loader.ts';

/** Read every JSON file under `content/` into a `ContentSource` (Node only). */
export function readContent(root: string): ContentSource {
  const files = readdirSync(join(root, 'content'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const path = relative(root, join(root, 'content', f))
        .split('\\')
        .join('/');
      try {
        return { path, data: JSON.parse(readFileSync(join(root, path), 'utf8')) as unknown };
      } catch (e) {
        throw new Error(`${path}: ${(e as Error).message}`, { cause: e });
      }
    });
  return sourceFromFiles(files);
}
