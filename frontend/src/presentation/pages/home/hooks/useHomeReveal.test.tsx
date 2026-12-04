import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useHomeReveal } from './useHomeReveal';

afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

it('keeps a revealed heading visible at the viewport edge until it fully leaves the buffer', () => {
  const observers: { callback: IntersectionObserverCallback; options?: IntersectionObserverInit }[] = [];
  class Observer {
    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) { observers.push({ callback, options }); }
    observe() {} unobserve() {} disconnect() {}
  }
  class Resize { observe() {} disconnect() {} }
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Resize);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  document.body.innerHTML = '<div class="public-home--member"><div class="home-community__board-heading">Representantes</div></div>';
  const target = document.querySelector('.home-community__board-heading')!;
  const { unmount } = renderHook(() => useHomeReveal());
  const entryObserver = observers.find(item => !item.options?.rootMargin && item.options?.threshold === 0)!;
  const exitObserver = observers.find(item => item.options?.rootMargin === '120px 0px 120px 0px')!;
  const notify = (observer: typeof entryObserver, isIntersecting: boolean) => observer.callback(
    [{ target, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver,
  );
  notify(entryObserver, true);
  expect(target).toHaveClass('is-scroll-visible');
  notify(entryObserver, false);
  expect(target).toHaveClass('is-scroll-visible');
  notify(exitObserver, false);
  expect(target).not.toHaveClass('is-scroll-visible');
  notify(exitObserver, true);
  expect(target).not.toHaveClass('is-scroll-visible');
  unmount();
});
