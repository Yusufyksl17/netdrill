import { useEffect, useState, type RefObject } from 'react';

/**
 * True while the element is wider than its box. A region that scrolls sideways must be
 * focusable so keyboard users can scroll it (WCAG 2.1.1); one that fits stays out of the tab order.
 */
export function useOverflows(ref: RefObject<HTMLElement | null>): boolean {
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(check);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    return () => observer?.disconnect();
  });
  return overflows;
}
