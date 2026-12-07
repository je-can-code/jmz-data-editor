/**
 * @vitest-environment jsdom
 */

import React, { useEffect, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { MuiSnackbarSeverity } from '@core/enums/MuiSnackbar.ts';
import { type DeleteCheck, type ListRowsOptions, useListRows } from '@presentation/hooks/useListRows.ts';
import { RowClipboard } from '@services/rows/RowClipboard.ts';
import { type KeyedIdentity, NUMBERED, type RowIdentity } from '@services/rows/RowIdentity.ts';
import { RowKeys } from '@services/rows/RowKeys.ts';

/**
 * `useListRows` is the list tools every board shares, and every edit it routes lands on disk with the next save. It
 * owes the boards six things. A database table only grows and shrinks at its end, while a keyed list adds, clones,
 * deletes and moves anywhere, minting keys nothing else uses. Every edit goes through the board's own updater, after
 * reading any edit the board is holding back. Once an edit lands, the row it left behind is shown- the new row, the
 * row that slid into a deleted row's place, the moved run still selected as a run- and only then does `rowRevision`
 * change, so a board re-reading its copy of the shown row reads the right one. A list's own check can refuse a Delete
 * or let it through with a warning. The arrow keys move one row and wrap. And with an address-bar name, a link selects
 * its row, while every row shown is written back, without the two ever fighting.
 */
describe('useListRows', () =>
{
  type Row = { id: number; name: string };
  type Quest = { key: string; name: string };

  /**
   * A keyed list's identity, as the quests board would supply it.
   */
  const QUESTS: KeyedIdentity<Quest> = {
    kind: 'keyed',
    keyOf: (quest) => quest.key,
    withKey: (quest, key) => ({ ...quest, key: String(key) }),
    mintKey: (seed, taken) => RowKeys.unique(String(seed), taken),
  };

  /**
   * Builds a table's rows, numbered from 1 by their place.
   * @param {string[]} names The name of each row, in order.
   * @returns {Row[]} The rows.
   */
  const tableOf = (names: string[]): Row[] => names.map((name, index) => ({ id: index + 1, name }));

  /**
   * Builds a keyed list's rows, each named after its key.
   * @param {string[]} keys The key of each row, in order.
   * @returns {Quest[]} The rows.
   */
  const questsOf = (keys: string[]): Quest[] => keys.map((key) => ({ key, name: key }));

  /**
   * Stands in for a board: it holds the rows and the shown row in React state, so edits really land and the hook's
   * selection really runs, and it records the shown row each time `rowRevision` changes, the way a board re-reading its
   * copy of the shown row would see it.
   * @param {TRow[]} initialRows The rows the board starts with.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {TRow} blank The list's blank row.
   * @param {Partial<ListRowsOptions<TRow, TRow>>} extra Any other options under test.
   * @param {string} address Where the router stands.
   * @param {number} startIndex The row the board shows at first.
   * @returns The rendered harness, and the spies standing in for the board.
   */
  const renderBoard = <TRow extends object>(
    initialRows: TRow[],
    identity: RowIdentity<TRow>,
    blank: TRow,
    extra: Partial<ListRowsOptions<TRow, TRow>> = {},
    address = '/board',
    startIndex = 0,
  ) =>
  {
    const notify = vi.fn();
    const shownAtRevision: number[] = [];
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={[ address ]}>{children}</MemoryRouter>
    );

    const rendered = renderHook(() =>
    {
      const [ rows, setRows ] = useState<TRow[]>(initialRows);
      const [ selectedIndex, setSelectedIndex ] = useState(startIndex);
      const listWrapperRef = useRef<HTMLDivElement | null>(null);
      const tools = useListRows<TRow, TRow>({
        listId: 'test.json#rows',
        listLabel: 'Tests',
        identity,
        rows,
        edit: setRows,
        toRow: (row) => row,
        fromRow: (row) => row,
        blankRow: () => ({ ...blank }),
        selectedIndex,
        onSelectIndex: setSelectedIndex,
        listWrapperRef,
        notify,
        ...extra,
      });

      // the shown row as a board's re-read effect, declared after the hook, would see it.
      const shownRef = useRef(selectedIndex);
      shownRef.current = selectedIndex;
      useEffect(() =>
      {
        shownAtRevision.push(shownRef.current);
      }, [ tools.rowRevision ]);

      return { tools, rows, selectedIndex, search: useLocation().search, editRows: setRows };
    }, { wrapper });

    return { ...rendered, notify, shownAtRevision };
  };

  /**
   * A click as the list hands it on, carrying whether Shift was held.
   * @param {boolean} shiftKey Whether Shift was held.
   * @returns {React.MouseEvent} The click.
   */
  const clickWith = (shiftKey: boolean): React.MouseEvent => ({ shiftKey }) as React.MouseEvent;

  /**
   * A key event as the list hands it on.
   * @param {string} key The key pressed.
   * @param {boolean} shiftKey Whether Shift was held.
   * @returns {React.KeyboardEvent<HTMLDivElement>} The event.
   */
  const keyDown = (key: string, shiftKey = false) =>
    ({ key, shiftKey, ctrlKey: false, altKey: false, metaKey: false, preventDefault: vi.fn() }) as unknown as
      React.KeyboardEvent<HTMLDivElement>;

  describe('Add', () =>
  {
    it('adds a numbered row at the end, numbered next, and shows it', () =>
    {
      // Arrange- the first actor shown, which a numbered add ignores.
      const board = renderBoard(tableOf([ 'Jerald', 'Rupert', 'Yelena' ]), NUMBERED, { id: 0, name: '' });

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert
      expect(board.result.current.rows.map((row) => row.id))
        .toEqual([ 1, 2, 3, 4 ]);
      expect(board.result.current.selectedIndex)
        .toBe(3);
      expect(board.notify)
        .toHaveBeenCalledWith('Added 1 row.', MuiSnackbarSeverity.Success);
    });

    it('adds a keyed row right after the shown row, under a key nothing uses, and shows it', () =>
    {
      // Arrange- the seed is taken, so the new key counts up.
      const board = renderBoard(questsOf([ 'newEntry', 'bera' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'newEntry', 'newEntry2', 'bera' ]);
      expect(board.result.current.selectedIndex)
        .toBe(1);
    });

    it('changes rowRevision only once the new row is shown', () =>
    {
      // Arrange
      const board = renderBoard(tableOf([ 'Jerald' ]), NUMBERED, { id: 0, name: '' });

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert- the board's re-read, on the revision, saw the new row (index 1), never the old one again.
      expect(board.shownAtRevision.at(-1))
        .toBe(1);
    });

    it('reads the rows through getRows before adding, so a held-back edit settles first', () =>
    {
      // Arrange
      const getRows = vi.fn(() => tableOf([ 'Jerald' ]));
      const board = renderBoard(tableOf([ 'Jerald' ]), NUMBERED, { id: 0, name: '' }, { getRows });

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert
      expect(getRows)
        .toHaveBeenCalled();
    });
  });

  describe('Clone', () =>
  {
    it('copies a numbered run onto the end, numbered next, and shows the first copy', () =>
    {
      // Arrange- a run over the first two rows.
      const board = renderBoard(tableOf([ 'Jerald', 'Rupert', 'Yelena' ]), NUMBERED, { id: 0, name: '' });
      act(() => board.result.current.tools.onRowClick(1, clickWith(true)));

      // Act
      act(() => board.result.current.tools.bar.clone.run());

      // Assert
      expect(board.result.current.rows.map((row) => `${row.id}: ${row.name}`))
        .toEqual([ '1: Jerald', '2: Rupert', '3: Yelena', '4: Jerald', '5: Rupert' ]);
      expect(board.result.current.selectedIndex)
        .toBe(3);
    });

    it('copies a keyed row right below it under a fresh key, adjusted by prepareClone', () =>
    {
      // Arrange
      const prepareClone = (copy: Quest): Quest => ({ ...copy, name: `${copy.name} (copy)` });
      const board = renderBoard(questsOf([ 'bera', 'yelena' ]), QUESTS, { key: '', name: '' }, { prepareClone });

      // Act
      act(() => board.result.current.tools.bar.clone.run());

      // Assert
      expect(board.result.current.rows)
        .toEqual([ { key: 'bera', name: 'bera' }, { key: 'bera_copy', name: 'bera (copy)' }, { key: 'yelena', name: 'yelena' } ]);
      expect(board.result.current.selectedIndex)
        .toBe(1);
    });

    it('offers nothing to clone on an empty list, and says why', () =>
    {
      // Arrange
      const board = renderBoard<Quest>([], QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.bar.clone.run());

      // Assert
      expect(board.result.current.tools.bar.clone)
        .toMatchObject({ disabled: true, reason: 'Select a row to clone.' });
      expect(board.notify)
        .toHaveBeenCalledWith('Select a row to clone.', MuiSnackbarSeverity.Warning);
    });

    it('inserts copies of rows from anywhere through insertCopies, and shows the first', () =>
    {
      // Arrange- a quest picked elsewhere, copied in at the top.
      const board = renderBoard(questsOf([ 'a', 'b' ]), QUESTS, { key: '', name: '' }, {}, '/board', 1);

      // Act
      act(() => board.result.current.tools.insertCopies([ { key: 'b', name: 'picked' } ], 0));

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'b_copy', 'a', 'b' ]);
      expect(board.result.current.selectedIndex)
        .toBe(0);
    });
  });

  describe('Delete', () =>
  {
    it('greys out a numbered row that is not at the end, and refuses it with the reason', () =>
    {
      // Arrange- the middle actor of three.
      const board = renderBoard(tableOf([ 'Jerald', 'Rupert', 'Yelena' ]), NUMBERED, { id: 0, name: '' }, {}, '/board', 1);

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert- nothing deleted, and the reason given.
      expect(board.result.current.rows)
        .toHaveLength(3);
      expect(board.result.current.tools.bar.delete.disabled)
        .toBe(true);
      expect(board.notify.mock.calls[ 0 ][ 0 ])
        .toContain('Only the last rows can be deleted');
    });

    it('deletes the last numbered row and shows the new last row', () =>
    {
      // Arrange
      const board = renderBoard(tableOf([ 'Jerald', 'Rupert', 'Yelena' ]), NUMBERED, { id: 0, name: '' }, {}, '/board', 2);

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert
      expect(board.result.current.rows.map((row) => row.name))
        .toEqual([ 'Jerald', 'Rupert' ]);
      expect(board.result.current.selectedIndex)
        .toBe(1);
      expect(board.notify)
        .toHaveBeenCalledWith('Deleted 1 row.', MuiSnackbarSeverity.Success);
    });

    it('leaves exactly one row selected after deleting a keyed run picked from the bottom up', () =>
    {
      // Arrange- click row 4, then Shift-click row 2: a run from 4 up to 2, showing row 2, with rows below it that
      // slide up into the run's old places once it goes.
      const rows = questsOf([ 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h' ]);
      const board = renderBoard(rows, QUESTS, { key: '', name: '' }, {}, '/board', 4);
      act(() => board.result.current.tools.onRowClick(4, clickWith(false)));
      act(() => board.result.current.tools.onRowClick(2, clickWith(true)));

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert- "c" to "e" are gone and "f" slid into row 2. It alone is selected: a leftover run would still cover
      // "g" and "h", and the next Del would clear rows nobody picked.
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'b', 'f', 'g', 'h' ]);
      expect(board.result.current.selectedIndex)
        .toBe(2);
      expect([ 0, 1, 2, 3, 4 ].map((index) => board.result.current.tools.isSelected(index)))
        .toEqual([ false, false, true, false, false ]);
    });

    it('shows nothing once the last row is gone', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'only' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert
      expect(board.result.current.rows)
        .toEqual([]);
      expect(board.result.current.selectedIndex)
        .toBe(-1);
    });

    it('lets the list\'s own check refuse a delete, and says why', () =>
    {
      // Arrange
      const deleteCheck = (): DeleteCheck => ({ refuse: 'Cannot delete the last category.' });
      const board = renderBoard(questsOf([ 'only' ]), QUESTS, { key: '', name: '' }, { deleteCheck });

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert
      expect(board.result.current.rows)
        .toHaveLength(1);
      expect(board.notify)
        .toHaveBeenCalledWith('Cannot delete the last category.', MuiSnackbarSeverity.Error);
    });

    it('lets the list\'s own check warn and still delete, showing the warning in place of the usual message', () =>
    {
      // Arrange
      const deleteCheck = (): DeleteCheck => ({ warn: '2 quests had this tag applied.' });
      const board = renderBoard(questsOf([ 'a', 'b' ]), QUESTS, { key: '', name: '' }, { deleteCheck });

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'b' ]);
      expect(board.notify)
        .toHaveBeenCalledWith('2 quests had this tag applied.', MuiSnackbarSeverity.Warning);
      expect(board.notify)
        .not.toHaveBeenCalledWith('Deleted 1 row.', MuiSnackbarSeverity.Success);
    });
  });

  describe('Move', () =>
  {
    it('moves a keyed run down a step and keeps it selected as a run', () =>
    {
      // Arrange- a run over rows 0 and 1, showing row 1.
      const board = renderBoard(questsOf([ 'a', 'b', 'c', 'd' ]), QUESTS, { key: '', name: '' });
      act(() => board.result.current.tools.onRowClick(1, clickWith(true)));

      // Act
      act(() => board.result.current.tools.bar.moveDown?.run());

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'c', 'a', 'b', 'd' ]);
      expect([ 0, 1, 2, 3 ].map((index) => board.result.current.tools.isSelected(index)))
        .toEqual([ false, true, true, false ]);
      expect(board.result.current.selectedIndex)
        .toBe(2);
    });

    it('greys out Move up on the first row, and says why', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'a', 'b' ]), QUESTS, { key: '', name: '' });

      // Act
      const { moveUp } = board.result.current.tools.bar;

      // Assert
      expect(moveUp)
        .toMatchObject({ disabled: true, reason: 'Already at the top.' });
    });

    it('never offers Move on a numbered list', () =>
    {
      // Arrange
      const board = renderBoard(tableOf([ 'Jerald', 'Rupert' ]), NUMBERED, { id: 0, name: '' });

      // Act
      const { moveUp, moveDown } = board.result.current.tools.bar;

      // Assert
      expect([ moveUp, moveDown ])
        .toEqual([ undefined, undefined ]);
    });

    it('moves the run to the gap a drag drops it in', () =>
    {
      // Arrange- row 0 dragged below row 2.
      const board = renderBoard(questsOf([ 'a', 'b', 'c', 'd' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.moveToGap(3));

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'b', 'c', 'a', 'd' ]);
      expect(board.result.current.selectedIndex)
        .toBe(2);
    });

    it('moves the rows a drag carried, rather than the selection, and shows them', () =>
    {
      // Arrange- row 0 is selected, and row 3, outside it, is the one dragged to the top.
      const board = renderBoard(questsOf([ 'a', 'b', 'c', 'd' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.moveToGap(0, [ 3 ]));

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'd', 'a', 'b', 'c' ]);
      expect(board.result.current.selectedIndex)
        .toBe(0);
    });

    it('writes nothing for a drop that leaves the rows where they were', () =>
    {
      // Arrange- row 1 dropped right against its own lower end.
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' });
      const before = board.result.current.rows;

      // Act
      act(() => board.result.current.tools.moveToGap(2, [ 1 ]));

      // Assert
      expect(board.result.current.rows)
        .toBe(before);
    });
  });

  describe('the arrow keys', () =>
  {
    it('move down a row', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.onListKeyDown(keyDown('ArrowDown')));

      // Assert
      expect(board.result.current.selectedIndex)
        .toBe(1);
    });

    it('wrap from the first row up to the last', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.onListKeyDown(keyDown('ArrowUp')));

      // Assert
      expect(board.result.current.selectedIndex)
        .toBe(2);
    });

    it('leave an arrow held with Shift alone', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' });

      // Act
      act(() => board.result.current.tools.onListKeyDown(keyDown('ArrowDown', true)));

      // Assert
      expect(board.result.current.selectedIndex)
        .toBe(0);
    });
  });

  describe('the address bar', () =>
  {
    it('follows a link to its row on load, and keeps the address naming it', () =>
    {
      // Arrange- the board starts on row 0, while the address names "c".
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' }, { urlParam: 'questKey' },
        '/quests?questKey=c');

      // Act- nothing beyond the load itself.
      const { selectedIndex, search, tools } = board.result.current;

      // Assert
      expect([ selectedIndex, search, tools.linkedIndex ])
        .toEqual([ 2, '?questKey=c', 2 ]);
    });

    it('writes a newly added row into the address', () =>
    {
      // Arrange
      const board = renderBoard(questsOf([ 'a' ]), QUESTS, { key: '', name: '' }, { urlParam: 'questKey' },
        '/quests?questKey=a');

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert
      expect(board.result.current.search)
        .toBe('?questKey=newEntry');
      expect(board.result.current.selectedIndex)
        .toBe(1);
    });

    it('hands keyboard focus back to the list after an action from the bar', () =>
    {
      // Arrange- a real list element, and focus elsewhere, on the bar's button.
      const list = document.createElement('div');
      list.tabIndex = 0;
      const button = document.createElement('button');
      document.body.append(list, button);
      button.focus();
      const board = renderBoard(questsOf([ 'a' ]), QUESTS, { key: '', name: '' }, { listWrapperRef: { current: list } });

      // Act
      act(() => board.result.current.tools.bar.add.run());

      // Assert
      expect(document.activeElement)
        .toBe(list);
      list.remove();
      button.remove();
    });

    it('keeps a moved row selected and named in the address, never the neighbour that took its place', () =>
    {
      // Arrange- "c" shown and named; moving it up puts "b" where it was for one commit.
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' }, { urlParam: 'questKey' },
        '/quests?questKey=c');

      // Act
      act(() => board.result.current.tools.bar.moveUp?.run());

      // Assert
      expect(board.result.current.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'c', 'b' ]);
      expect([ board.result.current.selectedIndex, board.result.current.search ])
        .toEqual([ 1, '?questKey=c' ]);
    });

    it('keeps a clone shown when its key is typed down to its source\'s', () =>
    {
      // Arrange- the clone, row 1, shown and named.
      const board = renderBoard(questsOf([ 'slime', 'slime_copy', 'wolf' ]), QUESTS, { key: '', name: '' },
        { urlParam: 'questKey' }, '/quests?questKey=slime_copy', 1);

      // Act- its key edited until it repeats the source's, as backspacing "_copy" away does.
      act(() => board.result.current.editRows((rows) => rows.map((quest, index) => (index === 1
        ? { ...quest, key: 'slime' }
        : quest))));

      // Assert
      expect([ board.result.current.selectedIndex, board.result.current.search ])
        .toEqual([ 1, '?questKey=slime' ]);
    });

    it('names the row that slid into a deleted row\'s place', () =>
    {
      // Arrange- "b" shown and named.
      const board = renderBoard(questsOf([ 'a', 'b', 'c' ]), QUESTS, { key: '', name: '' }, { urlParam: 'questKey' },
        '/quests?questKey=b');

      // Act
      act(() => board.result.current.tools.bar.delete.run());

      // Assert
      expect([ board.result.current.selectedIndex, board.result.current.search ])
        .toEqual([ 1, '?questKey=c' ]);
    });
  });

  describe('a refused paste', () =>
  {
    it('names both lists by their labels', async () =>
    {
      // Arrange- quests on the clipboard, pasted into this list.
      const copied = RowClipboard.copy('config.quest.json#quests', questsOf([ 'bera' ]), 'Quests');
      const board = renderBoard(questsOf([ 'a' ]), QUESTS, { key: '', name: '' }, { readClipboard: async () => copied });

      // Act
      await act(async () => board.result.current.tools.menu.clipboard.onPaste());

      // Assert
      expect(board.notify)
        .toHaveBeenCalledWith('Quests rows cannot be pasted into Tests.', MuiSnackbarSeverity.Warning);
    });
  });
});
