// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { examQuestions, practiceContent } from '@/data/practice';

describe('scenario-only steps (D-UX-09)', () => {
  const content = practiceContent();
  const only = [...content.questions.values()].filter((q) => q.scenarioOnly);

  it('exist, and each one is a step of a playable scenario set', () => {
    expect(only.length).toBeGreaterThanOrEqual(3);
    const steps = new Set([...content.scenarios.values()].flatMap((s) => s.steps));
    for (const q of only) expect(steps.has(q.id)).toBe(true);
  });

  it('stay out of topic sessions and exams', () => {
    const inTopics = new Set([...content.byTopic.values()].flat().map((q) => q.id));
    const inExam = new Set(examQuestions(content, [], ['exhibit', 'mcq']).map((q) => q.id));
    for (const q of only) {
      expect(inTopics.has(q.id)).toBe(false);
      expect(inExam.has(q.id)).toBe(false);
    }
  });

  it('no scenario set reuses an output question from Diagnose', () => {
    const diagnose = new Set(
      [...content.byTopic.values()]
        .flat()
        .filter((q) => q.type === 'exhibit' || q.type === 'investigate')
        .map((q) => q.id),
    );
    for (const s of content.scenarios.values()) {
      expect(s.steps.filter((id) => diagnose.has(id))).toEqual([]);
    }
  });
});
