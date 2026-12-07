import React from 'react';
import { Box, Button, IconButton, Stack, type SxProps, type Theme, Tooltip, Typography } from '@mui/material';
import { Add, ArrowDownward, ArrowUpward, ContentCopy, DeleteOutline } from '@mui/icons-material';

/**
 * One of the list tools' actions, as a button or a menu item draws it: what it does, whether it can be done right now,
 * and, when it can't, why not, in words the author reads in the tooltip.
 */
type RowAction = {
  run: () => void;
  disabled: boolean;
  reason: string;
};

/**
 * What the bar under a list needs.
 */
type RowToolsBarProps = {
  /**
   * How many rows the list holds, shown at the bar's end.
   */
  rowCount: number;

  add: RowAction;
  clone: RowAction;
  delete: RowAction;

  /**
   * Present only on a list whose rows can be moved, which a database table's never can.
   */
  moveUp?: RowAction;
  moveDown?: RowAction;
};

/**
 * How a list that draws its own rows holds them: in a box of its own that scrolls once the rows outgrow it, the way the
 * shared list scrolls its rows, so the bar under the list stays in reach however long the list grows. The box scrolling
 * is also what lets a drag scroll the list along near its edges.
 */
const SELF_DRAWN_ROWS_STYLE: React.CSSProperties = {
  maxHeight: '60vh',
  overflowY: 'auto',
  outline: 'none',
};

/**
 * The class on each button's label, which a bar too narrow for its labels hides, leaving the button's icon.
 */
const LABEL_CLASS = 'row-tools-label';

/**
 * The class on the row count's full spelling, "12 rows", which a narrow bar trades for the bare number.
 */
const COUNT_FULL_CLASS = 'row-tools-count-full';

/**
 * The class on the row count's bare number, shown only once the full spelling no longer fits.
 */
const COUNT_SHORT_CLASS = 'row-tools-count-short';

/**
 * The widths, in pixels, at and under which the bar folds something away so that it never wraps onto a second line:
 * first the row count's word, then the buttons' labels. Move up and Move down take room of their own, so a bar holding
 * them folds sooner.
 */
const FOLD_WIDTHS_PX = {
  withMoves: { countWord: 380, labels: 352 },
  withoutMoves: { countWord: 312, labels: 285 },
};

/**
 * Builds the bar's style: one line that never wraps, folding the row count down to its number and then the buttons down
 * to their icons as the list it sits under narrows. The bar measures its own width to decide, as a container, so it
 * folds the same way in a narrow sidebar as in a narrow card.
 * @param {boolean} hasMoves Whether the bar holds Move up and Move down.
 * @returns {SxProps<Theme>} The bar's style.
 */
const barSx = (hasMoves: boolean): SxProps<Theme> =>
{
  const widths = hasMoves
    ? FOLD_WIDTHS_PX.withMoves
    : FOLD_WIDTHS_PX.withoutMoves;

  return {
    px: 0.5,
    py: 0.5,
    borderTop: 1,
    borderColor: 'divider',
    flexShrink: 0,
    flexWrap: 'nowrap',
    containerType: 'inline-size',
    [`& .${COUNT_SHORT_CLASS}`]: { display: 'none' },
    [`@container (max-width: ${widths.countWord}px)`]: {
      [`& .${COUNT_FULL_CLASS}`]: { display: 'none' },
      [`& .${COUNT_SHORT_CLASS}`]: { display: 'inline' },
    },
    [`@container (max-width: ${widths.labels}px)`]: {
      [`& .${LABEL_CLASS}`]: { display: 'none' },
      '& .MuiButton-root': { minWidth: 0 },
      '& .MuiButton-startIcon': { margin: 0 },
    },
  };
};

/**
 * Wraps a control in the tooltip that says why it is disabled, or leaves it bare when it isn't. A disabled control
 * takes no pointer events, so the tooltip hangs off a span around it instead.
 * @param {{ action: RowAction, title: string, children: React.ReactElement }} props The action, what the control does
 * when enabled, and the control.
 * @returns {React.JSX.Element} The control, with its tooltip.
 */
const ActionTooltip = (props: { action: RowAction; title: string; children: React.ReactElement }) =>
{
  const { action, title, children } = props;
  return (
    <Tooltip title={action.disabled ? action.reason : title}>
      <span>{children}</span>
    </Tooltip>
  );
};

/**
 * The slim bar under every list that edits rows: Add, Clone and Delete, Move up and Move down where the list allows it,
 * and the row count. It sits in the same place under every list, so adding or removing rows works the same way on every
 * board. A list drawn by {@link VirtualizedSidebarList} gets it for free; a list that draws itself mounts it under its
 * rows with the same props, and holds its rows in {@link SELF_DRAWN_ROWS_STYLE} so the bar stays in reach. However
 * narrow the list, the bar stays one line: each button keeps its name for screen readers and tests even once its label
 * folds away to the icon.
 * @param {RowToolsBarProps} props The actions and the row count.
 * @returns {React.JSX.Element} The bar.
 */
const RowToolsBar = (props: RowToolsBarProps) =>
{
  const { rowCount, add, clone, delete: remove, moveUp, moveDown } = props;
  const rowWord = rowCount === 1
    ? 'row'
    : 'rows';

  return (
    <Stack direction={'row'} spacing={0.5} alignItems={'center'} sx={barSx(moveUp !== undefined)}>
      <ActionTooltip action={add} title={'Add a new row'}>
        <Button size={'small'} startIcon={<Add/>} aria-label={'Add'} disabled={add.disabled} onClick={add.run}>
          <span className={LABEL_CLASS}>Add</span>
        </Button>
      </ActionTooltip>
      <ActionTooltip action={clone} title={'Copy the selected rows into new rows'}>
        <Button size={'small'} startIcon={<ContentCopy/>} aria-label={'Clone'} disabled={clone.disabled} onClick={clone.run}>
          <span className={LABEL_CLASS}>Clone</span>
        </Button>
      </ActionTooltip>
      <ActionTooltip action={remove} title={'Delete the selected rows'}>
        <Button
          size={'small'}
          color={'error'}
          startIcon={<DeleteOutline/>}
          aria-label={'Delete'}
          disabled={remove.disabled}
          onClick={remove.run}
        >
          <span className={LABEL_CLASS}>Delete</span>
        </Button>
      </ActionTooltip>
      {moveUp === undefined
        ? null
        : (
          <ActionTooltip action={moveUp} title={'Move up'}>
            <IconButton size={'small'} aria-label={'Move up'} disabled={moveUp.disabled} onClick={moveUp.run}>
              <ArrowUpward fontSize={'small'}/>
            </IconButton>
          </ActionTooltip>
        )}
      {moveDown === undefined
        ? null
        : (
          <ActionTooltip action={moveDown} title={'Move down'}>
            <IconButton size={'small'} aria-label={'Move down'} disabled={moveDown.disabled} onClick={moveDown.run}>
              <ArrowDownward fontSize={'small'}/>
            </IconButton>
          </ActionTooltip>
        )}
      <Box sx={{ flex: 1 }}/>
      <Typography
        variant={'caption'}
        color={'text.secondary'}
        noWrap
        title={`${rowCount} ${rowWord}`}
        sx={{ pr: 0.5, minWidth: 0 }}
      >
        <span className={COUNT_FULL_CLASS}>{`${rowCount} ${rowWord}`}</span>
        <span className={COUNT_SHORT_CLASS}>{rowCount}</span>
      </Typography>
    </Stack>
  );
};

export { RowToolsBar, SELF_DRAWN_ROWS_STYLE };
export type { RowAction, RowToolsBarProps };
