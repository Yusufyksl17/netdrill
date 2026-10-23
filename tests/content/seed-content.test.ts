// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkContent, loadContent, QuestionSchema, sourceFromFiles } from '@/core/content';
import spec from '../../docs/PROJECT_SPEC.md?raw';

const json = import.meta.glob<unknown>('/content/**/*.json', { eager: true, import: 'default' });
const files = Object.entries(json).map(([path, data]) => ({ path: path.slice(1), data }));

describe('seed content', () => {
  const { bundle, issues } = loadContent(sourceFromFiles(files));

  it('loads without schema errors', () => {
    expect(issues).toEqual([]);
  });

  it('passes every check, and every item grades itself correct', () => {
    // content:check runs 50 variants per template; 10 keep the unit tests fast.
    const report = checkContent(bundle, { variants: 10 });
    expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(report.variantsChecked).toBeGreaterThan(bundle.questions.length);
  });

  it('has about 60 templates for the three seed topics', () => {
    expect(bundle.questions.length).toBeGreaterThanOrEqual(60);
    for (const topic of ['cli-basics', 'vlans', 'trunking']) {
      const types = new Set(
        bundle.questions
          .filter((q) => q.item.topicId === topic && !q.item.type.endsWith('-lab'))
          .map((q) => q.item.type),
      );
      // Labs (Phase 7) come on top of these.
      expect([...types].sort()).toEqual([
        'fill-blank',
        'match',
        'mcq',
        'multi-select',
        'order-lines',
        'type-command',
      ]);
    }
  });
});

describe('Wave 1 content (Phase 5)', () => {
  const { bundle } = loadContent(sourceFromFiles(files));
  const wave1 = bundle.topics.filter((t) => t.wave === 1 && t.id !== 'troubleshooting-tools');

  it('reaches about 350 templates and 10 diagnose scenarios (spec §4.10)', () => {
    expect(bundle.questions.length).toBeGreaterThanOrEqual(350);
    const diagnose = bundle.questions.filter(
      (q) => q.item.type === 'exhibit' || q.item.type === 'investigate',
    );
    expect(diagnose.length).toBeGreaterThanOrEqual(10);
    expect(bundle.questions.some((q) => q.item.type === 'investigate')).toBe(true);
  });

  it('covers the 13 Wave 1 topics with every L1–L3 type', () => {
    expect(wave1).toHaveLength(13);
    for (const topic of wave1) {
      const types = new Set(
        bundle.questions.filter((q) => q.item.topicId === topic.id).map((q) => q.item.type),
      );
      for (const type of ['mcq', 'match', 'fill-blank', 'order-lines', 'type-command']) {
        expect([topic.id, types.has(type as never)]).toEqual([topic.id, true]);
      }
    }
  });
});

describe('spec appendix B', () => {
  it('every sample question fits the schema', () => {
    const appendix = spec.slice(spec.indexOf('## Appendix B'), spec.indexOf('## Appendix C'));
    const samples = [...appendix.matchAll(/```json\n([\s\S]*?)```/g)].map(
      (m) => JSON.parse(m[1]!) as unknown,
    );
    expect(samples).toHaveLength(10);
    for (const sample of samples) expect(QuestionSchema.safeParse(sample).error).toBeUndefined();
  });
});
