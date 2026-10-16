/**
 * `npm run content:check` (spec §4.9, §8.10): schema, ids, links between files, and
 * self-grading of every question (50 variants per parameterised template).
 * Exits with code 1 when any error is found; warnings are printed but do not fail.
 */
import { fileURLToPath } from 'node:url';
import { checkContent } from '../src/core/content/check.ts';
import { loadContent } from '../src/core/content/loader.ts';
import { readContent } from './content-files.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const { bundle, issues: loadIssues } = loadContent(readContent(root));
const report = checkContent(bundle);
const issues = [...loadIssues, ...report.issues];

for (const issue of issues) {
  const tag = issue.severity === 'error' ? 'ERROR' : 'warn ';
  console.log(`${tag} ${issue.where}: ${issue.message}`);
}

const errors = issues.filter((i) => i.severity === 'error').length;
const warnings = issues.length - errors;
const byStatus = (s: string) => bundle.questions.filter((q) => q.item.status === s).length;
console.log(
  [
    '',
    `Topics: ${bundle.topics.length} · misconceptions: ${bundle.misconceptions.length} · grammar packs: ${bundle.grammar.length}`,
    `Atoms: ${bundle.atoms.length} · questions: ${bundle.questions.length} ` +
      `(published ${byStatus('published')}, review ${byStatus('review')}, draft ${byStatus('draft')})`,
    `Self-graded variants: ${report.variantsChecked}`,
    errors === 0
      ? `content:check passed (${warnings} warning${warnings === 1 ? '' : 's'})`
      : `content:check FAILED: ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`,
  ].join('\n'),
);
process.exit(errors === 0 ? 0 : 1);
