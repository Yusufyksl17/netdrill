import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { updateSettings } from '@/app/settings';
import { gradeQuestion, makeVariant, type LabQuestion, type QuestionResult } from '@/core/content';
import { practiceContent } from '@/data/practice';
import { LabView } from '@/features/practice/questions/LabView';
import type { Draft } from '@/features/practice/questions/types';

function lab(id: string): LabQuestion {
  const q = practiceContent().questions.get(id);
  if (!q) throw new Error(`no question ${id}`);
  return makeVariant(q, 1).question as LabQuestion;
}

function Harness({ q }: { q: LabQuestion }) {
  const [draft, setDraft] = useState<Draft>();
  const [result, setResult] = useState<QuestionResult>();
  const check = () =>
    draft &&
    setResult(gradeQuestion(q, draft.response, { topologies: practiceContent().topologies }));
  return (
    <MemoryRouter>
      <LabView question={q} seed={7} result={result} onDraft={setDraft} onSubmit={check} />
      <button type="button" disabled={!draft} onClick={check}>
        Check
      </button>
      <p data-testid="outcome">{result?.outcome ?? ''}</p>
    </MemoryRouter>
  );
}

const outcome = () => screen.getByTestId('outcome').textContent;
const roas = () => lab('inter-vlan.roas-subif.lab.001');

beforeEach(() => {
  updateSettings({ answerMode: 'type', cliHelp: true });
});

describe('lab screen', () => {
  it('terminal: starts at R1>, runs the lines and grades the final state', async () => {
    const q = roas();
    render(<Harness q={q} />);
    expect(screen.getByText(/You are at R1>/)).toBeInTheDocument();
    for (const task of q.tasks) {
      for (const s of task.solution) {
        await userEvent.click(
          within(screen.getByRole('group', { name: 'Device' })).getByRole('button', {
            name: s.device,
          }),
        );
        const box = screen.getByRole('textbox', { name: `Command on ${s.device}` });
        for (const line of ['enable', 'configure terminal', ...s.lines, 'end']) {
          await userEvent.type(box, `${line}{Enter}`);
        }
      }
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
    expect(screen.getAllByLabelText('Done')).toHaveLength(q.tasks.length);
  });

  it('terminal: shows the IOS error and the prompt, and a wrong lab marks tasks not done', async () => {
    const q = roas();
    render(<Harness q={q} />);
    const box = screen.getByRole('textbox', { name: 'Command on R1' });
    await userEvent.type(box, 'configure terminal{Enter}');
    expect(screen.getByText(/you are in user EXEC mode/)).toBeInTheDocument();
    await userEvent.type(box, 'enable{Enter}');
    expect(screen.getByText('R1#')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('incorrect');
    expect(screen.getAllByLabelText('Not done')).toHaveLength(q.tasks.length);
    // The model answer starts at R1>, with enable (D-P7-02).
    expect(screen.getAllByText('enable').length).toBeGreaterThan(0);
  });

  it('guided: put each task’s lines in order', async () => {
    const q = roas();
    render(<Harness q={q} />);
    await userEvent.click(screen.getByRole('button', { name: 'Guided' }));
    for (const task of q.tasks) {
      for (const s of task.solution) {
        const group = screen.getAllByRole('group', { name: `Lines for ${s.device}` });
        for (const line of s.lines) {
          // A device may have one group per task; pick the one that still offers this line.
          const button = group
            .flatMap((g) => within(g).queryAllByRole('button', { name: line }))
            .find((b) => !b.hasAttribute('disabled'))!;
          await userEvent.click(button);
        }
      }
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
  });

  it('troubleshoot: shows the symptom and asks for the root cause', () => {
    const q = lab('ospf.passive-interface.troubleshoot.001');
    render(<Harness q={q} />);
    expect(screen.getByText('Symptom:')).toBeInTheDocument();
    if (q.type !== 'troubleshoot-lab' || !q.rootCause) throw new Error('shape');
    expect(screen.getByText(q.rootCause.stem)).toBeInTheDocument();
  });
});
