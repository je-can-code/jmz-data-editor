/**
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRowRevisionEffect } from '@presentation/hooks/useRowRevisionEffect.ts';

/**
 * A board that keeps a copy of its shown row re-reads it through `useRowRevisionEffect` whenever the list tools
 * rewrite rows under it. The hook owes the board two things. It re-reads exactly once per revision change, through the
 * newest re-read the board drew, so the re-read sees the newest list. And it never runs on the board's first draw,
 * when a link in the address bar may be naming another row, or on a render that changed something else.
 */
describe('useRowRevisionEffect', () =>
{
  it('stays quiet on the first draw', () =>
  {
    // Arrange
    const reread = vi.fn();

    // Act
    renderHook(() => useRowRevisionEffect(0, reread));

    // Assert
    expect(reread)
      .not.toHaveBeenCalled();
  });

  it('stays quiet on a render that leaves the revision alone', () =>
  {
    // Arrange
    const reread = vi.fn();
    const { rerender } = renderHook(({ revision }) => useRowRevisionEffect(revision, reread), {
      initialProps: { revision: 3 },
    });

    // Act
    rerender({ revision: 3 });

    // Assert
    expect(reread)
      .not.toHaveBeenCalled();
  });

  it('re-reads once when the revision changes, through the newest re-read', () =>
  {
    // Arrange- the re-read the board draws second is the one that must run.
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ revision, reread }) => useRowRevisionEffect(revision, reread), {
      initialProps: { revision: 0, reread: first },
    });

    // Act
    rerender({ revision: 1, reread: second });

    // Assert
    expect(first)
      .not.toHaveBeenCalled();
    expect(second)
      .toHaveBeenCalledTimes(1);
  });
});
