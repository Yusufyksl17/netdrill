import {
  loadContent,
  sourceFromFiles,
  type ContentBundle,
  type ContentIssue,
} from '@/core/content';

/**
 * Every JSON file under `content/`, bundled by Vite. Phase 3 replaces this with the per-topic
 * lazy packs of spec §8.3; for now only the developer pages import it (and they load lazily).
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
