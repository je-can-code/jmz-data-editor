import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MuiSnackbarSeverity } from '@core/enums/MuiSnackbar.ts';
import type { RowAction, RowToolsBarProps } from '@presentation/components/board/RowToolsBar.tsx';
import type { RowMenuItem, RowToolsMenuProps } from '@presentation/components/board/RowToolsMenu.tsx';
import { useRowClipboard } from '@presentation/hooks/useRowClipboard.ts';
import { type RowIdentity, RowIdentities } from '@services/rows/RowIdentity.ts';
import type { RowKey } from '@services/rows/RowKeys.ts';
import { type RowSelection, RowSelector } from '@services/rows/RowSelector.ts';
import { type DeleteCheck, RowStructure } from '@services/rows/RowStructure.ts';

/**
 * What a board tells {@link useListRows} about its list. The required pieces are the "abstract" part every list must
 * supply; the optional ones are "virtual", with defaults that suit most lists. None of them can change what an action
 * itself does: a list may add menu items, check a Delete or adjust a copy, and that is all.
 */
type ListRowsOptions<TModel extends object, TRow extends object> = {
  /**
   * The clipboard marker: a database table's file name, or a config list's file name and list, such as
   * `config.quest.json#quests`.
   */
  listId: string;

  /**
   * What messages call the list ("Quests", "SDP panels"). Required for a keyed list; a database table's file name
   * stands in when left out.
   */
  listLabel?: string;

  /**
   * How the list knows its rows. A keyed list's board rows are its disk rows, so its identity reads both.
   */
  identity: RowIdentity<TRow>;

  /**
   * The list as the board shows it.
   */
  rows: TModel[];

  /**
   * The rows including any edit the board is holding back, read at the start of every action. Left out, the rows as
   * shown. Skills holds a keystroke's edit back for a moment, and reading through it settles it first, so it can never
   * land on a row that has since moved or gone.
   */
  getRows?: () => TModel[];

  /**
   * Writes the list, always through an updater run against the list React hands it.
   */
  edit: (update: (rows: TModel[]) => TModel[]) => void;

  /**
   * A board row as the list writes it to disk; a plain config row maps to itself.
   */
  toRow: (model: TModel) => TRow;

  /**
   * Builds a board row out of a row as the list writes it to disk.
   */
  fromRow: (row: TRow) => TModel;

  /**
   * The content of a brand-new row, built fresh on every call; the tools give it its number or key. Clear resets rows
   * to it too.
   */
  blankRow: () => TRow;

  selectedIndex: number;

  /**
   * Shows a row, or nothing at all for -1, which is what an emptied list gets.
   */
  onSelectIndex: (index: number) => void;

  listWrapperRef: React.RefObject<HTMLDivElement | null>;
  notify: (message: string, severity: MuiSnackbarSeverity) => void;

  /**
   * Clone's deep copy of a row, in its disk shape. Left out, the row's disk shape run through `structuredClone`, so
   * a clone never shares an array with its source.
   */
  copyRow?: (model: TModel) => TRow;

  /**
   * The seed a keyed list mints a new row's key from; "newEntry" when left out. A numbered list ignores it.
   */
  addSeed?: RowKey;

  /**
   * Whether Move is offered. Left out, keyed lists offer it and numbered lists never do; a numbered list can't move a
   * row without renumbering everything below it.
   */
  canMove?: boolean;

  /**
   * The query name the selected row lives under in the address bar, such as `actorId`. With one, the hook owns the
   * address bar for this list: it follows links to a row, and writes back every row it shows.
   */
  urlParam?: string;

  /**
   * The list's own extra menu items, after the shared ones.
   */
  extraMenuItems?: RowMenuItem[];

  /**
   * A list's own check, run before a Delete goes ahead.
   */
  deleteCheck?: (rows: TModel[], indices: number[]) => DeleteCheck;

  /**
   * Adjusts each copy, in its disk shape, before Clone inserts it: SDP's subgroups name a copy "Name (copy)".
   */
  prepareClone?: (copy: TRow) => TRow;

  /**
   * Reads the clipboard for the menu's paste; see {@link useRowClipboard}.
   */
  readClipboard?: (marker: string) => Promise<string | null>;
};

/**
 * Where the list should scroll to, and a counter that changes every time it should, even back to the same row.
 */
type ScrollTarget = {
  index: number;
  revision: number;
};

/**
 * What a list needs from {@link useListRows} to draw its rows, its bar and its menu.
 */
type RowToolsHandle = {
  isSelected: (index: number) => boolean;
  onRowClick: (index: number, event: React.MouseEvent) => void;
  onRowContextMenu: (index: number, event: React.MouseEvent) => void;

  /**
   * Del clears the selection; the arrow keys move to the next or previous row, wrapping at either end.
   */
  onListKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;

  bar: RowToolsBarProps;
  menu: RowToolsMenuProps;

  /**
   * Changes whenever the tools rewrite a row or move the selection. A board keys anything it holds for the shown row
   * on this- editors with typed but unapplied input, or a copy of the row itself- so it starts over.
   */
  rowRevision: number;

  /**
   * The row the address bar names, or -1. A board that picks its first row by itself holds off while a link names
   * another.
   */
  linkedIndex: number;

  scrollTarget: ScrollTarget;
  selection: RowSelection;

  /**
   * Whether the list's rows can be moved, which decides whether its rows draw a drag grip.
   */
  canMove: boolean;

  /**
   * Moves rows so the first lands at a gap between rows, as a drag drops them: the rows given, or else the selected
   * run. A drop that leaves them where they were changes nothing.
   */
  moveToGap: (gap: number, indices?: number[]) => void;
};

/**
 * Everything {@link RowToolsHandle} carries, plus what a board's own code may call.
 */
type ListRowsHandle<TRow extends object> = RowToolsHandle & {
  /**
   * Inserts deep copies of the rows given at an index, minting their keys the way Clone does, and selects the first.
   */
  insertCopies: (rows: TRow[], index: number) => void;
};

/**
 * A selection the tools make once their edit has landed, found in the list the render after the edit shows.
 */
type PendingSelection =
  | { kind: 'key'; key: RowKey }
  | { kind: 'index'; index: number }
  | { kind: 'run'; firstKey: RowKey; lastKey: RowKey; headAtEnd: boolean };

/**
 * Why a numbered list's Delete is greyed out anywhere but the end.
 */
const NUMBERED_DELETE_REASON = 'Only the last rows can be deleted, since everything else in the game points at rows '
  + 'by their number. Clear empties this one instead.';

/**
 * Counts rows in a sentence.
 * @param {number} count How many rows.
 * @returns {string} The count, with "row" or "rows" after it.
 */
const rowCountLabel = (count: number): string =>
{
  return `${count} ${count === 1 ? 'row' : 'rows'}`;
};

/**
 * Explains why the selected rows can't be deleted, or nothing when they can.
 * @param {boolean} allowed Whether they can be.
 * @param {number} selectedCount How many rows are selected.
 * @returns {string} The reason, for the tooltip.
 */
const deleteReason = (allowed: boolean, selectedCount: number): string =>
{
  if (allowed)
  {
    return '';
  }

  return selectedCount === 0
    ? 'Select a row to delete.'
    : NUMBERED_DELETE_REASON;
};

/**
 * Explains why the selected rows can't move a step, or nothing when they can.
 * @param {number} rowCount How many rows the list holds.
 * @param {number[]} indices The selected run.
 * @param {number} step -1 for up, 1 for down.
 * @returns {string} The reason, for the tooltip.
 */
const moveReason = (rowCount: number, indices: number[], step: number): string =>
{
  if (indices.length === 0)
  {
    return 'Select a row to move.';
  }

  if (RowStructure.canMove(rowCount, indices, step))
  {
    return '';
  }

  return step < 0
    ? 'Already at the top.'
    : 'Already at the bottom.';
};

/**
 * The list tools: every action a list offers on its rows, the same on every board. It composes
 * {@link useRowClipboard} for Copy, Paste, Clear, Shift-click runs and the right-click menu's position, and adds Add,
 * Clone, Delete and Move, the bar under the list, the merged menu, the arrow keys, the address bar and scrolling.
 *
 * Every edit goes through the board's own updater, so it saves like any other change. The row to show afterwards is
 * picked once the edit has landed, by its number or key, in an effect after the render that shows it: a board's own
 * select handler reads the list it closes over, and this way it always sees the new one. `rowRevision` changes only
 * after that selection has run, so a board re-reading its copy of the shown row reads the right row.
 * @param {ListRowsOptions<TModel, TRow>} options The board's list, how it knows and edits its rows, and its extras.
 * @returns {ListRowsHandle<TRow>} What the board's list needs to draw its rows, bar and menu, and what the board may call.
 */
const useListRows = <TModel extends object, TRow extends object>(
  options: ListRowsOptions<TModel, TRow>,
): ListRowsHandle<TRow> =>
{
  const {
    listId,
    listLabel,
    identity,
    rows,
    getRows = () => rows,
    edit,
    toRow,
    fromRow,
    blankRow,
    selectedIndex,
    onSelectIndex,
    listWrapperRef,
    notify,
    copyRow = (model: TModel) => structuredClone(toRow(model)),
    addSeed = 'newEntry',
    canMove = identity.kind === 'keyed',
    urlParam,
    extraMenuItems = [],
    deleteCheck,
    prepareClone,
    readClipboard,
  } = options;

  // a keyed list's board rows are its disk rows, so one identity reads both.
  const modelIdentity = identity as unknown as RowIdentity<TModel>;

  /**
   * Reads the number or key of a board row.
   * @param {TModel} model The row.
   * @returns {RowKey} Its number or key.
   */
  const keyOfModel = (model: TModel): RowKey => RowIdentities.keyOf(modelIdentity, model);

  /**
   * Builds a board row from a disk row of its own, so no two rows ever share an array or an object.
   * @param {TRow} row The disk row.
   * @returns {TModel} The board row.
   */
  const freshFromRow = (row: TRow): TModel => fromRow(structuredClone(row));

  const clipboard = useRowClipboard<TModel, TRow>({
    table: listId,
    listLabel,
    identity,
    selectedIndex,
    onSelectIndex,
    listWrapperRef,
    getRows,
    toRow,
    fromRow: freshFromRow,
    blankRow: blankRow(),
    applyPaste: edit,
    notify,
    readClipboard,
  });

  const pendingRef = useRef<PendingSelection | null>(null);
  const [ structuralRevision, setStructuralRevision ] = useState(0);
  const [ scrollTarget, setScrollTarget ] = useState<ScrollTarget>({ index: -1, revision: 0 });

  /**
   * Asks the list to scroll a row into view.
   * @param {number} index The row.
   */
  const scrollTo = (index: number): void =>
  {
    setScrollTarget((previous) => ({ index, revision: previous.revision + 1 }));
  };

  /**
   * Builds a brand-new row under the number or key minted for it.
   * @param {RowKey} key The number or key.
   * @returns {TModel} The new board row.
   */
  const createRow = (key: RowKey): TModel => freshFromRow(RowIdentities.withKey(identity, blankRow(), key));

  /**
   * Builds a deep copy of a row under the number or key minted for it, adjusted the list's own way.
   * @param {TModel} model The row to copy.
   * @param {RowKey} key The copy's number or key.
   * @returns {TModel} The copy, as a board row.
   */
  const cloneRow = (model: TModel, key: RowKey): TModel =>
  {
    const copied = RowIdentities.withKey(identity, copyRow(model), key);
    const prepared = prepareClone === undefined
      ? copied
      : prepareClone(copied);

    return fromRow(prepared);
  };

  /**
   * Hands keyboard focus back to the list once an action from the bar has run, so Del, the arrows and the copy keys go
   * on acting on its rows without another click on one.
   */
  const focusList = (): void =>
  {
    listWrapperRef.current?.focus();
  };

  /**
   * Reads the rows at the start of an action, settling any edit the board is holding back, with the run as it stands.
   * @returns {{ current: TModel[], indices: number[] }} The rows, and the selected run's indices.
   */
  const readSelection = (): { current: TModel[]; indices: number[] } =>
  {
    const current = getRows();
    return {
      current,
      indices: RowSelector.indices(clipboard.selection, current.length),
    };
  };

  /**
   * Adds a new row: at the end of a numbered list, or right after the selection in a keyed one.
   */
  const handleAdd = (): void =>
  {
    const { current, indices } = readSelection();
    const afterIndex = indices.length === 0
      ? -1
      : indices[ indices.length - 1 ];

    // learn the new row's key from the rows as they are, then write the same add through the board's updater.
    const planned = RowStructure.add(modelIdentity, current, afterIndex, addSeed, createRow);
    edit((latest) => RowStructure.add(modelIdentity, latest, afterIndex, addSeed, createRow).rows);
    pendingRef.current = { kind: 'key', key: planned.addedKey };
    notify('Added 1 row.', MuiSnackbarSeverity.Success);
    focusList();
  };

  /**
   * Inserts copies of the rows given at an index, minting keys as Clone does.
   * @param {TModel[]} sources The rows to copy.
   * @param {number} atIndex Where a keyed list's copies start.
   */
  const insertCopiesOf = (sources: TModel[], atIndex: number): void =>
  {
    const current = getRows();
    const planned = RowStructure.insertCopies(modelIdentity, current, sources, atIndex, cloneRow);
    edit((latest) => RowStructure.insertCopies(modelIdentity, latest, sources, atIndex, cloneRow).rows);
    pendingRef.current = { kind: 'key', key: planned.addedKey };
    notify(`Cloned ${rowCountLabel(sources.length)}.`, MuiSnackbarSeverity.Success);
    focusList();
  };

  /**
   * Copies the selected run into new rows: at the end of a numbered list, or right after the run in a keyed one.
   */
  const handleClone = (): void =>
  {
    const { current, indices } = readSelection();
    if (indices.length === 0)
    {
      notify('Select a row to clone.', MuiSnackbarSeverity.Warning);
      return;
    }

    const sources = indices.map((index) => current[ index ]);
    insertCopiesOf(sources, indices[ indices.length - 1 ] + 1);
  };

  /**
   * Deletes the selected run, after the list's own check, and shows the row that slid into its place.
   */
  const handleDelete = (): void =>
  {
    const { current, indices } = readSelection();
    if (RowStructure.canDelete(modelIdentity, current.length, indices) === false)
    {
      notify(deleteReason(false, indices.length), MuiSnackbarSeverity.Warning);
      return;
    }

    // the list's own check can refuse the delete outright, or let it through with a warning.
    const check = deleteCheck === undefined
      ? {}
      : deleteCheck(current, indices);
    if (check.refuse !== undefined)
    {
      notify(check.refuse, MuiSnackbarSeverity.Error);
      return;
    }

    const planned = RowStructure.delete(current, indices);
    edit((latest) => RowStructure.delete(latest, indices).rows);
    pendingRef.current = { kind: 'index', index: planned.selectIndex };
    focusList();

    // a warning replaces the usual message, since it is what the author most needs to read.
    if (check.warn === undefined)
    {
      notify(`Deleted ${rowCountLabel(indices.length)}.`, MuiSnackbarSeverity.Success);
      return;
    }

    notify(check.warn, MuiSnackbarSeverity.Warning);
  };

  /**
   * Moves the selected run so its first row lands at a target, and keeps it selected as a run.
   * @param {number[]} indices The run.
   * @param {number} target Where its first row lands, counted in the new list.
   */
  const moveRunTo = (indices: number[], target: number): void =>
  {
    const current = getRows();
    const planned = RowStructure.moveTo(current, indices, target);
    edit((latest) => RowStructure.moveTo(latest, indices, target).rows);
    focusList();

    // the run keeps the end the board was showing.
    const { anchor, head } = clipboard.selection;
    pendingRef.current = {
      kind: 'run',
      firstKey: keyOfModel(planned.rows[ planned.first ]),
      lastKey: keyOfModel(planned.rows[ planned.last ]),
      headAtEnd: head >= anchor,
    };
  };

  /**
   * Moves the selected run a step up or down.
   * @param {number} step -1 for up, 1 for down.
   */
  const handleMove = (step: number): void =>
  {
    const { current, indices } = readSelection();
    if (canMove === false || RowStructure.canMove(current.length, indices, step) === false)
    {
      return;
    }

    moveRunTo(indices, Math.min(...indices) + step);
  };

  /**
   * Moves rows to a gap between rows, as a drag drops them: the rows the drag carried, or else the selected run.
   * @param {number} gap The gap, from 0 before the first row to the row count after the last.
   * @param {number[] | undefined} carried The rows the drag carried, in order; the selected run when left out.
   */
  const handleMoveToGap = (gap: number, carried?: number[]): void =>
  {
    const indices = carried ?? readSelection().indices;
    if (canMove === false || indices.length === 0)
    {
      return;
    }

    // a drop inside the rows' own span, or right against it, leaves them where they were, so nothing is written.
    const target = RowStructure.targetForGap(indices, gap);
    if (target === Math.min(...indices))
    {
      return;
    }

    moveRunTo(indices, target);
  };

  /**
   * Finds where a pending selection landed in the list as this render shows it.
   * @param {PendingSelection} pending The selection.
   * @returns {RowSelection | null} The run to select, or null when the row it names is gone.
   */
  const resolvePending = (pending: PendingSelection): RowSelection | null =>
  {
    const indexOf = (key: RowKey): number => rows.findIndex((row) => keyOfModel(row) === key);

    switch (pending.kind)
    {
      case 'key':
      {
        const index = indexOf(pending.key);
        return index === -1
          ? null
          : RowSelector.single(index);
      }
      case 'index':
        return RowSelector.single(pending.index);
      case 'run':
      {
        const first = indexOf(pending.firstKey);
        const last = indexOf(pending.lastKey);
        if (first === -1 || last === -1)
        {
          return null;
        }

        return pending.headAtEnd
          ? { anchor: first, head: last }
          : { anchor: last, head: first };
      }
    }
  };

  // the address bar: which row it names, and whether the list has rows to name yet.
  const location = useLocation();
  const navigate = useNavigate();
  const linkedKey = urlParam === undefined
    ? null
    : new URLSearchParams(location.search).get(urlParam);
  const shownKey = selectedIndex >= 0 && selectedIndex < rows.length
    ? String(keyOfModel(rows[ selectedIndex ]))
    : null;

  // an address naming the shown row's key names the shown row, even while another row shares that key, as a clone
  // does for a moment when its "_copy" is typed away. otherwise the first row with the key, or -1 for none.
  let linkedIndex = -1;
  if (linkedKey !== null)
  {
    linkedIndex = linkedKey === shownKey
      ? selectedIndex
      : rows.findIndex((row) => String(keyOfModel(row)) === linkedKey);
  }

  const hasRows = rows.length > 0;
  const followingLinkRef = useRef<number | null>(null);

  // true for the one commit in which an edit's rows have landed but the row it left behind is not selected yet. the
  // selected index still points where it did before the edit, so the row there may be a neighbour that slid into its
  // place, and writing that neighbour into the address would send the selection after it.
  const settlingRef = useRef(false);

  // the effects below run when their own trigger changes, and read everything else as it stands at that moment
  // through this ref, rather than re-running every time any of it changes.
  const latestRef = useRef({ clipboard, resolvePending, scrollTo, selectedIndex, linkedIndex, urlParam, location, navigate });
  latestRef.current = { clipboard, resolvePending, scrollTo, selectedIndex, linkedIndex, urlParam, location, navigate };

  // once an edit has landed, select what it left behind, then tell the board its rows changed. every edit hands back
  // a new list, so the render that shows it is the one after which this runs.
  useEffect(() =>
  {
    const pending = pendingRef.current;
    if (pending === null)
    {
      return;
    }

    pendingRef.current = null;
    settlingRef.current = true;
    const latest = latestRef.current;
    const target = latest.resolvePending(pending);
    if (target !== null)
    {
      latest.clipboard.select(target);
      latest.scrollTo(target.head);
    }

    setStructuralRevision((revision) => revision + 1);
  }, [ rows ]);

  // follow a link to a row, on load and whenever the address changes.
  useEffect(() =>
  {
    const latest = latestRef.current;
    if (latest.urlParam === undefined || latest.linkedIndex === -1 || latest.linkedIndex === latest.selectedIndex)
    {
      return;
    }

    followingLinkRef.current = latest.linkedIndex;
    latest.clipboard.select(RowSelector.single(latest.linkedIndex));
    latest.scrollTo(latest.linkedIndex);
  }, [ location.search, hasRows ]);

  // write the shown row back into the address, unless a link is still being followed to another row. it runs again
  // once an edit's selection has settled, so the row an edit left behind is written even when its key matches the
  // one the stale index showed for a commit.
  useEffect(() =>
  {
    const latest = latestRef.current;
    if (latest.urlParam === undefined || shownKey === null || settlingRef.current)
    {
      return;
    }

    // a link still on its way to its row keeps the address as it is.
    if (followingLinkRef.current !== null && followingLinkRef.current !== latest.selectedIndex)
    {
      return;
    }

    followingLinkRef.current = null;
    const params = new URLSearchParams(latest.location.search);
    if (params.get(latest.urlParam) === shownKey)
    {
      return;
    }

    params.set(latest.urlParam, shownKey);
    latest.navigate(`${latest.location.pathname}?${params.toString()}`, { replace: true });
  }, [ shownKey, structuralRevision ]);

  // an edit's selection settles within the commit it lands in, so the address may be written again from the next one.
  useEffect(() =>
  {
    settlingRef.current = false;
  });

  /**
   * Del clears; the arrow keys move to the next or previous row, wrapping at either end, as Skills and States always
   * have. Every other key, and every arrow held with a modifier, is left for the board.
   * @param {React.KeyboardEvent<HTMLDivElement>} event The key event from the list.
   */
  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void =>
  {
    clipboard.onListKeyDown(event);
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
    {
      return;
    }

    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || rows.length === 0)
    {
      return;
    }

    event.preventDefault();
    const step = event.key === 'ArrowDown'
      ? 1
      : -1;

    // with nothing shown, Down starts at the top and Up at the bottom.
    let next = (selectedIndex + step + rows.length) % rows.length;
    if (selectedIndex < 0)
    {
      next = step > 0
        ? 0
        : rows.length - 1;
    }

    clipboard.select(RowSelector.single(next));
    scrollTo(next);
  };

  // what the bar and the menu offer, as the selection stands right now.
  const indices = RowSelector.indices(clipboard.selection, rows.length);
  const deleteAllowed = RowStructure.canDelete(modelIdentity, rows.length, indices);
  const add: RowAction = { run: handleAdd, disabled: false, reason: '' };
  const clone: RowAction = {
    run: handleClone,
    disabled: indices.length === 0,
    reason: indices.length === 0
      ? 'Select a row to clone.'
      : '',
  };
  const remove: RowAction = {
    run: handleDelete,
    disabled: deleteAllowed === false,
    reason: deleteReason(deleteAllowed, indices.length),
  };
  const moveUp: RowAction | undefined = canMove
    ? {
      run: () => handleMove(-1),
      disabled: RowStructure.canMove(rows.length, indices, -1) === false,
      reason: moveReason(rows.length, indices, -1),
    }
    : undefined;
  const moveDown: RowAction | undefined = canMove
    ? {
      run: () => handleMove(1),
      disabled: RowStructure.canMove(rows.length, indices, 1) === false,
      reason: moveReason(rows.length, indices, 1),
    }
    : undefined;

  return {
    isSelected: clipboard.isSelected,
    onRowClick: clipboard.onRowClick,
    onRowContextMenu: clipboard.onRowContextMenu,
    onListKeyDown: handleListKeyDown,
    bar: {
      rowCount: rows.length,
      add,
      clone,
      delete: remove,
      moveUp,
      moveDown,
    },
    menu: {
      clipboard: clipboard.menu,
      rowCount: rows.length,
      add,
      clone,
      delete: remove,
      moveUp,
      moveDown,
      extraItems: extraMenuItems,
    },
    rowRevision: clipboard.pasteRevision + structuralRevision,
    linkedIndex,
    scrollTarget,
    selection: clipboard.selection,
    canMove,
    moveToGap: handleMoveToGap,
    insertCopies: (sources: TRow[], index: number) => insertCopiesOf(sources.map((source) => fromRow(source)), index),
  };
};

export { useListRows };
export type { DeleteCheck, ListRowsHandle, ListRowsOptions, RowToolsHandle, ScrollTarget };
