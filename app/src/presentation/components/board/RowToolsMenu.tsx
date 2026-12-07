import React from 'react';
import { Divider, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import {
  Add,
  ArrowDownward,
  ArrowUpward,
  Backspace,
  ContentCopy,
  ContentPaste,
  DeleteOutline,
  LibraryAdd,
} from '@mui/icons-material';
import type { RowAction } from '@presentation/components/board/RowToolsBar.tsx';

/**
 * Where a right click opened a list's menu, in viewport pixels.
 */
type RowClipboardMenuPosition = {
  top: number;
  left: number;
};

/**
 * The clipboard half of a list's right-click menu, as {@link useRowClipboard} hands it over: where the menu is open,
 * and what its Copy, Paste and Clear items do. {@link RowToolsMenu} draws these items beside the list tools' own.
 */
type RowClipboardMenuProps = {
  /**
   * Where the menu is open, or null while it is closed.
   */
  position: RowClipboardMenuPosition | null;

  /**
   * Copies the selected rows.
   */
  onCopy: () => void;

  /**
   * Pastes copied rows onto the selected rows.
   */
  onPaste: () => void;

  /**
   * Resets the selected rows to the list's blank row, keeping each row's own id or key.
   */
  onClear: () => void;

  /**
   * Closes the menu without doing anything.
   */
  onClose: () => void;
};

/**
 * A list's own extra menu item, added after the shared ones, such as SDP's "Clone from...". A list may add items, but
 * never replaces the shared ones.
 */
type RowMenuItem = {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  reason?: string;
};

/**
 * What the right-click menu on a list needs: the clipboard half from {@link useRowClipboard}, which also says where the
 * menu is open, and the structural actions from {@link useListRows}.
 */
type RowToolsMenuProps = {
  clipboard: RowClipboardMenuProps;

  /**
   * How many rows the list holds; with none, there is nothing to copy, paste onto, or clear.
   */
  rowCount: number;

  add: RowAction;
  clone: RowAction;
  delete: RowAction;
  moveUp?: RowAction;
  moveDown?: RowAction;
  extraItems: RowMenuItem[];
};

/**
 * Why the clipboard items can't run on a list with no rows.
 */
const NO_ROWS_REASON = 'There are no rows yet.';

/**
 * One item of the menu, with its icon, its label, and the keyboard shortcut that does the same thing, if any. A
 * disabled item says why in its tooltip, hung off a span since a disabled item takes no pointer events.
 * @param {{ icon: React.ReactNode, label: string, shortcut?: string, disabled: boolean, reason: string, onClick: () => void }} props
 * What the item shows, whether it can run, why not, and what it does.
 * @returns {React.JSX.Element} The item.
 */
const ToolItem = (props: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled: boolean;
  reason: string;
  onClick: () => void;
}) =>
{
  const { icon, label, shortcut, disabled, reason, onClick } = props;
  const item = (
    <MenuItem dense disabled={disabled} onClick={onClick}>
      <ListItemIcon>{icon}</ListItemIcon>
      <ListItemText>{label}</ListItemText>
      {shortcut === undefined
        ? null
        : (
          <Typography variant={'body2'} color={'text.secondary'} sx={{ ml: 3 }}>
            {shortcut}
          </Typography>
        )}
    </MenuItem>
  );

  // only a disabled item needs its reason spelled out.
  if (disabled === false || reason === '')
  {
    return item;
  }

  return (
    <Tooltip title={reason} placement={'right'}>
      <span>{item}</span>
    </Tooltip>
  );
};

/**
 * The right-click menu on every list that edits rows, the same on every board: Add, Clone and Delete; Copy, Paste and
 * Clear with the shortcuts that do the same; Move up and Move down where the list allows it; then any items of the
 * list's own. Choosing an item closes the menu first, so the action runs against the board as it stands.
 * @param {RowToolsMenuProps} props Where the menu is open, and what each item does.
 * @returns {React.JSX.Element} The menu, rendered closed while it has no position.
 */
const RowToolsMenu = (props: RowToolsMenuProps) =>
{
  const { clipboard, rowCount, add, clone, delete: remove, moveUp, moveDown, extraItems } = props;
  const noRows = rowCount === 0;

  /**
   * Closes the menu, then runs an action.
   * @param {() => void} run The action.
   * @returns {() => void} The item's click handler.
   */
  const closingThen = (run: () => void) => () =>
  {
    clipboard.onClose();
    run();
  };

  return (
    <Menu
      open={clipboard.position !== null}
      onClose={clipboard.onClose}
      anchorReference={'anchorPosition'}
      anchorPosition={clipboard.position ?? undefined}
    >
      <ToolItem icon={<Add fontSize={'small'}/>} label={'Add'} disabled={add.disabled} reason={add.reason}
        onClick={closingThen(add.run)}/>
      <ToolItem icon={<LibraryAdd fontSize={'small'}/>} label={'Clone'} disabled={clone.disabled} reason={clone.reason}
        onClick={closingThen(clone.run)}/>
      <ToolItem icon={<DeleteOutline fontSize={'small'}/>} label={'Delete'} disabled={remove.disabled}
        reason={remove.reason} onClick={closingThen(remove.run)}/>
      <Divider/>
      <ToolItem icon={<ContentCopy fontSize={'small'}/>} label={'Copy'} shortcut={'Ctrl+C'} disabled={noRows}
        reason={NO_ROWS_REASON} onClick={clipboard.onCopy}/>
      <ToolItem icon={<ContentPaste fontSize={'small'}/>} label={'Paste'} shortcut={'Ctrl+V'} disabled={noRows}
        reason={NO_ROWS_REASON} onClick={clipboard.onPaste}/>
      <ToolItem icon={<Backspace fontSize={'small'}/>} label={'Clear'} shortcut={'Del'} disabled={noRows}
        reason={NO_ROWS_REASON} onClick={clipboard.onClear}/>
      {moveUp === undefined || moveDown === undefined
        ? null
        : [
          <Divider key={'move-divider'}/>,
          <ToolItem key={'move-up'} icon={<ArrowUpward fontSize={'small'}/>} label={'Move up'}
            disabled={moveUp.disabled} reason={moveUp.reason} onClick={closingThen(moveUp.run)}/>,
          <ToolItem key={'move-down'} icon={<ArrowDownward fontSize={'small'}/>} label={'Move down'}
            disabled={moveDown.disabled} reason={moveDown.reason} onClick={closingThen(moveDown.run)}/>,
        ]}
      {extraItems.length === 0
        ? null
        : [
          <Divider key={'extra-divider'}/>,
          ...extraItems.map((extra) => (
            <ToolItem key={extra.label} icon={extra.icon ?? null} label={extra.label} disabled={extra.disabled ?? false}
              reason={extra.reason ?? ''} onClick={closingThen(extra.onClick)}/>
          )),
        ]}
    </Menu>
  );
};

export { RowToolsMenu };
export type { RowClipboardMenuPosition, RowClipboardMenuProps, RowMenuItem, RowToolsMenuProps };
