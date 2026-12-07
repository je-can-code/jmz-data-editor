/**
 * How far the pointer has to travel, in pixels, before a press on a row's grip becomes a drag. The command list
 * drags at the same distance, so a slightly shaky click never moves anything in either place.
 */
const DRAG_THRESHOLD_PX = 4;

/**
 * How close to a list's top or bottom edge, in pixels, the pointer has to be for the list to scroll along with a drag.
 */
const EDGE_SCROLL_ZONE_PX = 32;

/**
 * How far a list scrolls on each animation frame while a drag sits in an edge zone.
 */
const EDGE_SCROLL_STEP_PX = 12;

/**
 * Which edge of a row the drop marker is drawn on: the top edge of the row a drop lands before, or the bottom edge of
 * the last row for a drop at the very end.
 */
type MarkerEdge = 'top' | 'bottom' | null;

/**
 * The top and bottom of one drawn row, in screen pixels.
 */
type RowBounds = {
  readonly top: number;
  readonly bottom: number;
};

/**
 * The decisions behind dragging rows by their grip: when a press becomes a drag, which rows it carries, which gap
 * between rows the pointer is over, whether the list should scroll along, and where the marker goes. The drop itself
 * is an ordinary Move, so everything a drag does after it lands is the list tools' own.
 */
class RowDrag
{
  /**
   * Determines whether the pointer has travelled far enough from where it was pressed to start a drag.
   * @param {number} originY Where the press was.
   * @param {number} clientY Where the pointer is now.
   * @returns {boolean} True once it has.
   */
  static passedThreshold(originY: number, clientY: number): boolean
  {
    return Math.abs(clientY - originY) >= DRAG_THRESHOLD_PX;
  }

  /**
   * Picks the rows a drag carries: the whole selected run when the grabbed row is part of it, or the grabbed row alone.
   * @param {readonly number[]} selected The selected run's indices.
   * @param {number} grabbed The row whose grip was pressed.
   * @returns {number[]} The rows to carry, in order.
   */
  static carried(selected: readonly number[], grabbed: number): number[]
  {
    return selected.includes(grabbed)
      ? [ ...selected ]
      : [ grabbed ];
  }

  /**
   * Finds the gap a pointer is over in a list whose rows are all one height, such as the shared list.
   * @param {number} offsetY How far down the list the pointer is, scrolling included.
   * @param {number} rowHeight Every row's height.
   * @param {number} rowCount How many rows the list holds.
   * @returns {number} The gap, from 0 before the first row to the row count after the last.
   */
  static gapForFixedRows(offsetY: number, rowHeight: number, rowCount: number): number
  {
    const nearest = Math.round(offsetY / rowHeight);
    return Math.min(rowCount, Math.max(0, nearest));
  }

  /**
   * Finds the gap a pointer is over in a list whose rows are measured where they are drawn: before the first row whose
   * middle the pointer is above, or after the last.
   * @param {number} clientY Where the pointer is.
   * @param {readonly RowBounds[]} bounds Every drawn row's top and bottom, in order.
   * @returns {number} The gap.
   */
  static gapForRowBounds(clientY: number, bounds: readonly RowBounds[]): number
  {
    const before = bounds.findIndex(row => clientY < (row.top + row.bottom) / 2);
    return before === -1
      ? bounds.length
      : before;
  }

  /**
   * Decides how far a list scrolls this frame while a drag is over it: up near its top edge, down near its bottom edge,
   * and not at all in between.
   * @param {number} clientY Where the pointer is.
   * @param {number} top The list's top edge.
   * @param {number} bottom The list's bottom edge.
   * @returns {number} Pixels to scroll: negative for up, positive for down, 0 for not at all.
   */
  static edgeScrollStep(clientY: number, top: number, bottom: number): number
  {
    if (clientY < top + EDGE_SCROLL_ZONE_PX)
    {
      return -EDGE_SCROLL_STEP_PX;
    }

    if (clientY > bottom - EDGE_SCROLL_ZONE_PX)
    {
      return EDGE_SCROLL_STEP_PX;
    }

    return 0;
  }

  /**
   * Decides which edge of a row, if any, shows the drop marker for a gap.
   * @param {number} index The row.
   * @param {number} rowCount How many rows the list holds.
   * @param {number | null} gap The gap the drag is over, or null while nothing is being dragged.
   * @returns {MarkerEdge} The edge to draw the marker on, or null for none.
   */
  static markerEdge(index: number, rowCount: number, gap: number | null): MarkerEdge
  {
    // a drop before a row marks that row's top.
    if (gap === index)
    {
      return 'top';
    }

    // a drop after everything marks the last row's bottom.
    if (gap === rowCount && index === rowCount - 1)
    {
      return 'bottom';
    }

    return null;
  }
}

export { DRAG_THRESHOLD_PX, RowDrag };
export type { MarkerEdge, RowBounds };
