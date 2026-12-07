/**
 * @vitest-environment jsdom
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { RowToolsHandle } from '@presentation/hooks/useListRows.ts';
import { type RowDragOptions, useRowDrag } from '@presentation/hooks/useRowDrag.ts';

/**
 * `useRowDrag` turns a press on a row's grip into a Move, and owes every list four things. Nothing moves until the
 * pointer travels past the drag threshold. A drag carries the selected run when the grabbed row is in it, and the
 * grabbed row alone otherwise. A drop lands at the gap under the pointer, through the list tools' own Move. And
 * Escape, or a release outside the list, cancels without moving anything. Moves and the release are followed across
 * the whole page, since the shared list redraws its rows, grips and all, while a drag is under way. A list whose rows
 * can't move never drags.
 */
describe('useRowDrag', () =>
{
  /**
   * The list's own element: a box from y 0 to 300 and x 0 to 200.
   */
  let listElement: HTMLDivElement;

  beforeEach(() =>
  {
    listElement = document.createElement('div');
    listElement.getBoundingClientRect = () => ({ top: 0, bottom: 300, left: 0, right: 200 }) as DOMRect;

    // the edge-scroll loop asks for frames; hand them out without ever running them, so no test scrolls by accident.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });

  afterEach(() =>
  {
    vi.restoreAllMocks();
  });

  /**
   * Builds the list tools a list would hand the hook, with a spy for Move.
   * @param {{ anchor: number, head: number }} selection The selected run.
   * @param {boolean} canMove Whether the list's rows can move.
   * @returns {RowToolsHandle} The tools.
   */
  const toolsWith = (selection: { anchor: number; head: number }, canMove = true): RowToolsHandle =>
  {
    return { selection, canMove, moveToGap: vi.fn() } as unknown as RowToolsHandle;
  };

  /**
   * Renders the hook over a five-row list whose gap is simply the pointer's y divided by 10.
   * @param {RowToolsHandle} rowTools The list tools.
   * @returns {ReturnType<typeof renderHook>} The rendered hook.
   */
  const renderDrag = (rowTools: RowToolsHandle) =>
  {
    const options: RowDragOptions = {
      rowTools,
      rowCount: 5,
      listElement: () => listElement,
      gapAt: (clientY) => Math.round(clientY / 10),
    };

    return renderHook(() => useRowDrag(options));
  };

  /**
   * Builds the press on a grip.
   * @param {number} clientY Where the press is, down the list.
   * @returns {React.PointerEvent<HTMLElement>} The press.
   */
  const pressAt = (clientY: number): React.PointerEvent<HTMLElement> =>
  {
    return {
      button: 0,
      clientX: 50,
      clientY,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as React.PointerEvent<HTMLElement>;
  };

  /**
   * Sends a pointer event across the page, where the drag follows it.
   * @param {string} type The event, such as pointermove.
   * @param {number} clientY Where the pointer is, down the list.
   * @param {number} clientX Where the pointer is, across the list.
   */
  const pointer = (type: string, clientY: number, clientX = 50): void =>
  {
    act(() =>
    {
      window.dispatchEvent(new MouseEvent(type, { clientX, clientY }));
    });
  };

  it('moves nothing when the pointer never travels past the threshold', () =>
  {
    // Arrange
    const rowTools = toolsWith({ anchor: 0, head: 0 });
    const drag = renderDrag(rowTools);
    act(() => drag.result.current.gripProps(1).onPointerDown(pressAt(15)));

    // Act- three pixels, one short of a drag.
    pointer('pointermove', 18);
    pointer('pointerup', 18);

    // Assert
    expect(rowTools.moveToGap)
      .not.toHaveBeenCalled();
  });

  it('carries the grabbed row alone when it is outside the selected run, and drops it at the gap', () =>
  {
    // Arrange- rows 0 and 1 selected; row 3 grabbed.
    const rowTools = toolsWith({ anchor: 0, head: 1 });
    const drag = renderDrag(rowTools);
    act(() => drag.result.current.gripProps(3).onPointerDown(pressAt(35)));

    // Act
    pointer('pointermove', 12);
    pointer('pointerup', 12);

    // Assert
    expect(rowTools.moveToGap)
      .toHaveBeenCalledWith(1, [ 3 ]);
  });

  it('carries the whole run when the grabbed row is in it', () =>
  {
    // Arrange- rows 1 to 3 selected, picked from the bottom up; row 2 grabbed.
    const rowTools = toolsWith({ anchor: 3, head: 1 });
    const drag = renderDrag(rowTools);
    act(() => drag.result.current.gripProps(2).onPointerDown(pressAt(25)));

    // Act
    pointer('pointermove', 48);
    pointer('pointerup', 48);

    // Assert
    expect(rowTools.moveToGap)
      .toHaveBeenCalledWith(5, [ 1, 2, 3 ]);
  });

  it('shows the marker at the gap under the pointer while dragging', () =>
  {
    // Arrange
    const drag = renderDrag(toolsWith({ anchor: 0, head: 0 }));
    act(() => drag.result.current.gripProps(0).onPointerDown(pressAt(5)));

    // Act
    pointer('pointermove', 31);

    // Assert
    expect(drag.result.current.markerGap)
      .toBe(3);
  });

  it('lifts no row before a press, nor while the press is short of a drag', () =>
  {
    // Arrange
    const drag = renderDrag(toolsWith({ anchor: 2, head: 2 }));
    const atRest = drag.result.current.isCarried(2);
    act(() => drag.result.current.gripProps(2).onPointerDown(pressAt(25)));

    // Act- three pixels, one short of a drag.
    pointer('pointermove', 28);

    // Assert
    expect([ atRest, drag.result.current.isCarried(2) ])
      .toEqual([ false, false ]);
  });

  it('lifts the carried rows while dragging, and none of the rows beside them', () =>
  {
    // Arrange- rows 1 and 2 selected; row 2 grabbed, so the run is carried and rows 0 and 3 stay behind.
    const drag = renderDrag(toolsWith({ anchor: 1, head: 2 }));
    act(() => drag.result.current.gripProps(2).onPointerDown(pressAt(25)));

    // Act
    pointer('pointermove', 45);

    // Assert
    const lifted = [ 0, 1, 2, 3 ].map((index) => drag.result.current.isCarried(index));
    expect(lifted)
      .toEqual([ false, true, true, false ]);
  });

  it('cancels on Escape, moving nothing and clearing the marker', () =>
  {
    // Arrange
    const rowTools = toolsWith({ anchor: 0, head: 0 });
    const drag = renderDrag(rowTools);
    act(() => drag.result.current.gripProps(0).onPointerDown(pressAt(5)));
    pointer('pointermove', 31);

    // Act
    act(() =>
    {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    pointer('pointerup', 31);

    // Assert
    expect(rowTools.moveToGap)
      .not.toHaveBeenCalled();
    expect(drag.result.current.markerGap)
      .toBeNull();
  });

  it('cancels a release outside the list', () =>
  {
    // Arrange
    const rowTools = toolsWith({ anchor: 0, head: 0 });
    const drag = renderDrag(rowTools);
    act(() => drag.result.current.gripProps(0).onPointerDown(pressAt(5)));
    pointer('pointermove', 31);

    // Act- released to the right of the list's box.
    pointer('pointerup', 31, 260);

    // Assert
    expect(rowTools.moveToGap)
      .not.toHaveBeenCalled();
  });

  it('never drags a list whose rows can\'t move', () =>
  {
    // Arrange- a numbered list.
    const rowTools = toolsWith({ anchor: 0, head: 0 }, false);
    const drag = renderDrag(rowTools);

    // Act
    act(() => drag.result.current.gripProps(0).onPointerDown(pressAt(5)));
    pointer('pointermove', 31);
    pointer('pointerup', 31);

    // Assert
    expect(rowTools.moveToGap)
      .not.toHaveBeenCalled();
    expect(drag.result.current.enabled)
      .toBe(false);
  });
});
