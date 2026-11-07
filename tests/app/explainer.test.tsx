import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import {
  findExplainer,
  ROUTER_IDS,
  type Role,
  type RouterId,
  type RouterView,
} from '@/features/explainers/explainers';

afterEach(cleanup);

/** The CCNA rule: highest priority, then highest router ID; priority 0 never takes part. */
function elect(routers: Record<RouterId, RouterView>): Partial<Record<RouterId, Role>> {
  const rid = (id: RouterId) => ROUTER_IDS[id].split('.').reduce((n, o) => n * 256 + +o, 0);
  const ids = Object.keys(routers) as RouterId[];
  const ranked = ids
    .filter((id) => routers[id].priority > 0 && !routers[id].down)
    .sort((a, b) => routers[b].priority - routers[a].priority || rid(b) - rid(a));
  const out: Partial<Record<RouterId, Role>> = {};
  ids.filter((id) => !routers[id].down).forEach((id) => (out[id] = 'DROTHER'));
  if (ranked[0]) out[ranked[0]] = 'DR';
  if (ranked[1]) out[ranked[1]] = 'BDR';
  return out;
}

describe('OSPF DR/BDR explainer content', () => {
  const ex = findExplainer('ospf-dr-bdr')!;
  const step = (title: string) => ex.steps.find((s) => s.title === title)!;
  const roles = (title: string) =>
    Object.fromEntries(
      Object.entries(step(title).scene.routers)
        .filter(([, v]) => !v.down)
        .map(([id, v]) => [id, v.role]),
    );

  it('the first election follows priority, then router ID', () => {
    const scene = step('The rest are DROTHERs').scene;
    expect(roles('The rest are DROTHERs')).toEqual(elect(scene.routers));
  });

  it('priority 0 is marked and never DR or BDR', () => {
    const from = ex.steps.findIndex((s) => s.title === 'Priority 0: not a candidate');
    for (const [i, s] of ex.steps.entries()) {
      for (const v of Object.values(s.scene.routers)) {
        if (v.priority === 0) {
          // Greyed out from the step that explains it.
          if (i >= from) expect(v.ineligible).toBe(true);
          expect(v.role === 'DR' || v.role === 'BDR').toBe(false);
        }
      }
    }
  });

  it('after the DR fails the BDR is promoted and the best of the rest is the new BDR', () => {
    const scene = step('The DR goes down').scene;
    expect(roles('The DR goes down')).toEqual({ R2: 'BDR', R3: 'DROTHER', R4: 'DR' });
    // R2 (priority 255) is the best of the routers left once R4 is DR.
    const rest = { ...scene.routers, R4: { ...scene.routers.R4, down: true } };
    expect(elect(rest).R2).toBe('DR');
  });

  it('the quick check answer is DROTHER (not preemptive)', () => {
    const check = step('Quick check').check!;
    expect(check.options[check.answer]).toBe('DROTHER');
    expect(check.reveal?.R1?.role).toBe('DROTHER');
  });
});

describe('explainer player', () => {
  function renderAt(path: string) {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return router;
  }

  it('the OSPF topic page links to the explainer', async () => {
    renderAt('/practice/ospf');
    const link = await screen.findByRole('link', { name: /DR\/BDR election/ }, { timeout: 5000 });
    expect(link.getAttribute('href')).toBe('/explain/ospf-dr-bdr');
  });

  it('steps through to the quick check and back to the topic', async () => {
    const router = renderAt('/explain/ospf-dr-bdr');
    const user = userEvent.setup();
    expect(
      await screen.findByRole('heading', { name: 'Why pick a leader?' }, { timeout: 5000 }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Back/ }).hasAttribute('disabled')).toBe(true);

    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('heading', { name: 'Routers say Hello' })).toBeTruthy();
    expect(screen.getByText('Hello → 224.0.0.5')).toBeTruthy();
    expect(screen.getByTestId('values-R1').textContent).toContain('pri 100');

    // Arrow keys move too.
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('heading', { name: 'Highest priority becomes DR' })).toBeTruthy();
    expect(screen.getByTestId('role-R1').textContent).toBe('DR');
    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByTestId('role-R1')).toBeNull();

    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('heading', { name: 'The rest are DROTHERs' })).toBeTruthy();
    expect(screen.getByTestId('adj-R2-R3').textContent).toBe('2-WAY');
    expect(screen.getByTestId('adj-R1-R2').textContent).toBe('FULL');

    while (!screen.queryByRole('heading', { name: 'Quick check' })) {
      await user.click(screen.getByRole('button', { name: /Next/ }));
    }
    const done = screen.getByRole('button', { name: 'Done' });
    expect(done.hasAttribute('disabled')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'DR' }));
    expect(screen.getByText(/Not quite/)).toBeTruthy();
    expect(screen.getByTestId('role-R1').textContent).toBe('DROTHER');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(router.state.location.pathname).toBe('/practice/ospf');
  });
});
