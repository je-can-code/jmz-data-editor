import { Box, type Theme } from '@mui/material';
import { DragIndicator } from '@mui/icons-material';
import type { GripProps, RowDragHandle } from '@presentation/hooks/useRowDrag.ts';
import { type MarkerEdge, RowDrag } from '@services/rows/RowDrag.ts';

/**
 * How thick the drop marker's line is, in pixels.
 */
const MARKER_THICKNESS_PX = 3;

/**
 * How faint a carried row draws while a drag is under way, so the rows being moved read as lifted out of the list.
 */
const CARRIED_OPACITY = 0.4;

/**
 * A row's style during a drag: the drop marker's line, and the faded look of a carried row, each left out when it
 * doesn't apply.
 */
type DragRowStyle = {
  boxShadow?: (theme: Theme) => string;
  opacity?: number;
};

/**
 * The handle at the left of a row that a drag picks the row up by. It only ever drags; a plain click on it does
 * nothing. It keeps its place in the row but shows only while the pointer is over its row, the element carrying
 * `data-row-index`, so a list at rest stays quiet.
 * @param {GripProps} props The handlers from {@link useRowDrag}.
 * @returns {React.JSX.Element} The grip.
 */
const RowGrip = (props: GripProps) =>
{
  return (
    <Box
      component={'span'}
      aria-label={'Drag to move'}
      title={'Drag to move'}
      onPointerDown={props.onPointerDown}
      onClick={props.onClick}
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
        cursor: 'grab',
        touchAction: 'none',
        userSelect: 'none',
        color: 'text.disabled',
        opacity: 0,
        transition: 'opacity 120ms',
        '[data-row-index]:hover &': { opacity: 1 },
        // a screen without a pointer that hovers has nothing to reveal the grip with, so there it always shows.
        '@media (hover: none)': { opacity: 1 },
        '&:hover': { color: 'text.secondary' },
      }}
    >
      <DragIndicator fontSize={'small'}/>
    </Box>
  );
};

/**
 * Draws the drop marker on a row's top or bottom edge as a line inside the row, so the rows around it never shift.
 * @param {MarkerEdge} edge The edge, from {@link RowDrag.markerEdge}, or null for no marker.
 * @returns {DragRowStyle} The row's marker style, or none.
 */
const dropMarkerSx = (edge: MarkerEdge): DragRowStyle =>
{
  if (edge === null)
  {
    return {};
  }

  // a line on the top edge for a drop before the row, on the bottom edge for a drop after the last row.
  const offset = edge === 'top'
    ? MARKER_THICKNESS_PX
    : -MARKER_THICKNESS_PX;
  return { boxShadow: (theme: Theme) => `inset 0 ${offset}px 0 0 ${theme.palette.primary.main}` };
};

/**
 * Styles one row for the drag under way: the drop marker on its edge when the carried rows would land there, and a
 * faded look when it is one of the rows being carried. With no drag under way, the row draws as it always does.
 * @param {RowDragHandle} drag The list's drag, from {@link useRowDrag}.
 * @param {number} index The row.
 * @param {number} rowCount How many rows the list holds.
 * @returns {DragRowStyle} The row's drag style, or none.
 */
const dragRowSx = (drag: RowDragHandle, index: number, rowCount: number): DragRowStyle =>
{
  const marker = dropMarkerSx(RowDrag.markerEdge(index, rowCount, drag.markerGap));
  return drag.isCarried(index)
    ? { ...marker, opacity: CARRIED_OPACITY }
    : marker;
};

export { dragRowSx, RowGrip };
