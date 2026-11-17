import {
  loadContent,
  sourceFromFiles,
  type ContentBundle,
  type ContentIssue,
} from '@/core/content';

/**
 * Every JSON file under `content/`, bundled by Vite as one lazily loaded chunk, English only:
 * translations come as separate packs (`src/data/translations.ts`, D-P9-10).
 */
const files = import.meta.glob<unknown>('/content/**/*.json', { eager: true, import: 'default' });

let cached: { bundle: ContentBundle; issues: ContentIssue[] } | undefined;

export function loadBundledContent(): { bundle: ContentBundle; issues: ContentIssue[] } {
  cached ??= loadContent(
    sourceFromFiles(Object.entries(files).map(([path, data]) => ({ path: path.slice(1), data }))),
    { trusted: import.meta.env.PROD },
  );
  return cached;
}
