import React, { useEffect, useRef, useState } from 'react';
import type { RowToolsHandle } from '@presentation/hooks/useListRows.ts';
import { RowDrag } from '@services/rows/RowDrag.ts';
import { RowSelector } from '@services/rows/RowSelector.ts';

/**
 * The handlers a row's grip carries. Only the press lands on the grip itself: the rest of a drag is followed across the
 * whole page, because the shared list redraws its rows as the marker moves, and the grip that was pressed may be gone
 * by the time the pointer moves or lifts.
 */
type GripProps = {
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
};

/**
 * What a list tells {@link useRowDrag} about itself.
 */
type RowDragOptions = {
  /**
   * The list tools, whose selection a drag carries and whose Move a drop goes through; none for a list without them.
   */
  rowTools: RowToolsHandle | undefined;

  /**
   * How many rows the list holds.
   */
  rowCount: number;

  /**
   * The list's own element. A release outside it cancels the drag, and near its top or bottom edge it scrolls along.
   */
  listElement: () => HTMLElement | null;

  /**
   * Finds the gap a pointer is over. Left out, it is measured from the list's drawn rows, each of which carries its
   * index in a `data-row-index` attribute.
   */
  gapAt?: (clientY: number) => number;
};

/**
 * What a list needs from {@link useRowDrag} to draw its grips and its drop marker.
 */
type RowDragHandle = {
  /**
   * Whether rows draw a grip at all: only on a list whose rows can move.
   */
  enabled: boolean;

  /**
   * The handlers for one row's grip.
   */
  gripProps: (index: number) => GripProps;

  /**
   * The gap the drop marker sits at while a drag is under way, or null.
   */
  markerGap: number | null;

  /**
   * Whether a row is one the drag under way carries, so the list can draw it lifted. False for every row while no drag
   * is under way, a press that hasn't yet travelled far enough to be one included.
   */
  isCarried: (index: number) => boolean;
};

/**
 * A drag from the moment a grip is pressed: the rows it carries, where the press was, whether it has travelled far
 * enough to be a drag yet, and the gap it is over.
 */
type DragState = {
  carried: number[];
  originY: number;
  active: boolean;
  gap: number | null;
};

/**
 * Finds the gap a pointer is over, by the list's own rule or else by measuring its drawn rows.
 * @param {RowDragOptions} options The list.
 * @param {number} clientY Where the pointer is.
 * @returns {number} The gap.
 */
const gapUnder = (options: RowDragOptions, clientY: number): number =>
{
  if (options.gapAt !== undefined)
  {
    return options.gapAt(clientY);
  }

  // measure every drawn row, each marked with its index, in the order the list draws them.
  const element = options.listElement();
  const rows = element === null
    ? []
    : [ ...element.querySelectorAll<HTMLElement>('[data-row-index]') ];
  const bounds = rows.map((row) =>
  {
    const rect = row.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom };
  });

  return RowDrag.gapForRowBounds(clientY, bounds);
};

/**
 * Determines whether a pointer is inside an element's box.
 * @param {{ clientX: number, clientY: number }} pointer Where the pointer is.
 * @param {HTMLElement} element The element.
 * @returns {boolean} True when it is.
 */
const isInside = (pointer: { clientX: number; clientY: number }, element: HTMLElement): boolean =>
{
  const rect = element.getBoundingClientRect();
  return pointer.clientX >= rect.left
    && pointer.clientX <= rect.right
    && pointer.clientY >= rect.top
    && pointer.clientY <= rect.bottom;
};

/**
 * Drags rows by a grip to move them, on any list whose rows can move. A press on a grip starts a possible drag, and
 * nothing moves until the pointer travels past the command list's drag threshold. The drag carries the selected run
 * when the grabbed row is in it, or just that row. While it is under way, the marker shows where the rows would land,
 * and the list scrolls along near its edges. Releasing drops the rows there, through the list tools' own Move, so a
 * drop selects, scrolls and saves exactly as Move does. Escape, or releasing outside the list, cancels.
 * @param {RowDragOptions} options The list tools, the list, and how to find a gap.
 * @returns {RowDragHandle} The grips' handlers and where the marker goes.
 */
const useRowDrag = (options: RowDragOptions): RowDragHandle =>
{
  const { rowTools, rowCount } = options;
  const enabled = rowTools !== undefined && rowTools.canMove;
  const [ drag, setDrag ] = useState<DragState | null>(null);

  // the page-wide listeners and the scroll loop run between draws, so they read the drag, the pointer and the list
  // through refs.
  const dragRef = useRef<DragState | null>(null);
  const pointerYRef = useRef(0);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  /**
   * Keeps the drag in state, for drawing the marker, and in its ref, for the listeners between draws.
   * @param {DragState | null} next The drag, or null when there is none.
   */
  const updateDrag = (next: DragState | null): void =>
  {
    dragRef.current = next;
    setDrag(next);
  };

  // while a press is down, follow the pointer anywhere on the page, drop where it lifts, and cancel on Escape.
  const dragging = drag !== null;
  useEffect(() =>
  {
    if (dragging === false)
    {
      return undefined;
    }

    /**
     * Ends the drag without moving anything.
     */
    const cancel = (): void =>
    {
      dragRef.current = null;
      setDrag(null);
    };

    /**
     * Follows the pointer, marking the gap below it once it has travelled far enough to be a drag.
     * @param {PointerEvent} event The move.
     */
    const onPointerMove = (event: PointerEvent): void =>
    {
      pointerYRef.current = event.clientY;
      const { current } = dragRef;

      // nothing moves until the pointer has travelled far enough from the press to mean it.
      if (current === null || (current.active === false && RowDrag.passedThreshold(current.originY, event.clientY) === false))
      {
        return;
      }

      const next = { ...current, active: true, gap: gapUnder(optionsRef.current, event.clientY) };
      dragRef.current = next;
      setDrag(next);
    };

    /**
     * Drops the carried rows at the marked gap, unless the drag never started or ended outside the list.
     * @param {PointerEvent} event The release.
     */
    const onPointerUp = (event: PointerEvent): void =>
    {
      const finished = dragRef.current;
      cancel();

      // a press that never became a drag, or a drop over no gap, moves nothing.
      const { rowTools: tools, listElement } = optionsRef.current;
      if (tools === undefined || finished === null || finished.active === false || finished.gap === null)
      {
        return;
      }

      // a release outside the list cancels the drag.
      const element = listElement();
      if (element === null || isInside(event, element) === false)
      {
        return;
      }

      tools.moveToGap(finished.gap, finished.carried);
    };

    /**
     * Cancels the drag on Escape.
     * @param {KeyboardEvent} event The key.
     */
    const onKeyDown = (event: KeyboardEvent): void =>
    {
      if (event.key !== 'Escape')
      {
        return;
      }

      event.preventDefault();
      cancel();
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', onKeyDown);
    return () =>
    {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ dragging ]);

  // near the list's top or bottom edge, scroll along a step each frame, and keep the marker on the gap below the
  // pointer as rows pass under it. the shared list draws only the rows on screen, so a long move needs this.
  const active = drag !== null && drag.active;
  useEffect(() =>
  {
    if (active === false)
    {
      return undefined;
    }

    let frame = 0;
    const step = (): void =>
    {
      const element = optionsRef.current.listElement();
      const { current } = dragRef;
      if (element !== null && current !== null)
      {
        const rect = element.getBoundingClientRect();
        const delta = RowDrag.edgeScrollStep(pointerYRef.current, rect.top, rect.bottom);
        const before = element.scrollTop;
        element.scrollTop += delta;

        // a list already at its end scrolls no further, and a gap that stayed put needs no redraw.
        const gap = gapUnder(optionsRef.current, pointerYRef.current);
        if (element.scrollTop !== before && gap !== current.gap)
        {
          const next = { ...current, gap };
          dragRef.current = next;
          setDrag(next);
        }
      }

      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [ active ]);

  /**
   * Builds one row's grip handlers.
   * @param {number} index The row.
   * @returns {GripProps} The handlers.
   */
  const gripProps = (index: number): GripProps => ({
    onPointerDown: (event) =>
    {
      // only the main button starts a drag, and only on a list whose rows can move.
      if (rowTools === undefined || rowTools.canMove === false || event.button !== 0)
      {
        return;
      }

      // keep the press from selecting text or reaching the row.
      event.preventDefault();
      event.stopPropagation();
      pointerYRef.current = event.clientY;

      const selected = RowSelector.indices(rowTools.selection, rowCount);
      updateDrag({ carried: RowDrag.carried(selected, index), originY: event.clientY, active: false, gap: null });
    },
    onClick: (event) =>
    {
      // a grip only drags, so a click on it never reaches the row and re-selects it after a drop.
      event.stopPropagation();
    },
  });

  return {
    enabled,
    gripProps,
    markerGap: drag !== null && drag.active
      ? drag.gap
      : null,
    isCarried: (index) => drag !== null && drag.active && drag.carried.includes(index),
  };
};

export { useRowDrag };
export type { GripProps, RowDragHandle, RowDragOptions };
