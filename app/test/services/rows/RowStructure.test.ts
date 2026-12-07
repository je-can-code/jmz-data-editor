import { describe, expect, it } from 'vitest';
import { type KeyedIdentity, NUMBERED } from '@services/rows/RowIdentity.ts';
import { type RowKey, RowKeys } from '@services/rows/RowKeys.ts';
import { RowStructure } from '@services/rows/RowStructure.ts';

/**
 * `RowStructure` decides every edit that changes a list's shape, and each one lands on disk with the next save. It
 * owes the lists four things. A database table only ever grows or shrinks at its end, because a row's id is its place
 * and everything in the project points at rows by it: a row added or deleted in the middle would re-aim every
 * reference below it. A keyed list can change anywhere, and every row it adds carries a key nothing else uses. Rows an
 * edit does not touch come back as the very same objects, so a board never sees an edit nobody made. And afterwards
 * the right row is known to show: the new one, the one that slid into a deleted row's place, or the moved block.
 */
describe('RowStructure', () =>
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
   * Builds a keyed list's rows, each named after its own key.
   * @param {string[]} keys The key of each row, in order.
   * @returns {Quest[]} The rows.
   */
  const questsOf = (keys: string[]): Quest[] => keys.map((key) => ({ key, name: key }));

  /**
   * Builds a blank table row under the number given.
   * @param {RowKey} id The row's id.
   * @returns {Row} The blank row.
   */
  const blankRow = (id: RowKey): Row => ({ id: Number(id), name: '' });

  /**
   * Builds a blank quest under the key given.
   * @param {RowKey} key The quest's key.
   * @returns {Quest} The blank quest.
   */
  const blankQuest = (key: RowKey): Quest => ({ key: String(key), name: '' });

  describe('add', () =>
  {
    it('adds a numbered row at the end, numbered next, whatever row is selected', () =>
    {
      // Arrange- the first row selected, which a numbered add ignores.
      const rows = tableOf([ 'Jerald', 'Rupert', 'Yelena' ]);

      // Act
      const added = RowStructure.add(NUMBERED, rows, 0, 'unused', blankRow);

      // Assert
      expect(added.rows.map((row) => row.id))
        .toEqual([ 1, 2, 3, 4 ]);
      expect(added.addedKey)
        .toBe(4);
    });

    it('adds a keyed row right after the selected row, under a key nothing uses', () =>
    {
      // Arrange- a list already holding the seed, with the first row selected.
      const rows = questsOf([ 'newQuest', 'bera' ]);

      // Act
      const added = RowStructure.add(QUESTS, rows, 0, 'newQuest', blankQuest);

      // Assert
      expect(added.rows.map((quest) => quest.key))
        .toEqual([ 'newQuest', 'newQuest2', 'bera' ]);
      expect(added.addedKey)
        .toBe('newQuest2');
    });

    it('adds a keyed row first when no row is selected', () =>
    {
      // Arrange
      const rows = questsOf([ 'bera' ]);

      // Act
      const added = RowStructure.add(QUESTS, rows, -1, 'newQuest', blankQuest);

      // Assert
      expect(added.rows.map((quest) => quest.key))
        .toEqual([ 'newQuest', 'bera' ]);
    });

    it('adds the first row of an empty keyed list', () =>
    {
      // Arrange- an empty list, which has no row to add after.
      const rows: Quest[] = [];

      // Act
      const added = RowStructure.add(QUESTS, rows, -1, 'newQuest', blankQuest);

      // Assert
      expect(added.rows)
        .toEqual([ { key: 'newQuest', name: '' } ]);
    });

    it('leaves every existing row the very same object', () =>
    {
      // Arrange
      const rows = questsOf([ 'bera', 'yelena' ]);

      // Act
      const added = RowStructure.add(QUESTS, rows, 0, 'newQuest', blankQuest);

      // Assert
      expect(added.rows[ 0 ])
        .toBe(rows[ 0 ]);
      expect(added.rows[ 2 ])
        .toBe(rows[ 1 ]);
    });
  });

  describe('insertCopies', () =>
  {
    /**
     * Copies a quest under a new key.
     * @param {Quest} quest The quest to copy.
     * @param {RowKey} key The copy's key.
     * @returns {Quest} The copy.
     */
    const copyQuest = (quest: Quest, key: RowKey): Quest => ({ ...quest, key: String(key) });

    it('inserts keyed copies of rows from anywhere at the index given, under fresh keys', () =>
    {
      // Arrange- a quest picked from elsewhere (as "Clone from..." would), copied in between the two rows.
      const rows = questsOf([ 'a', 'b' ]);
      const picked: Quest = { key: 'b', name: 'picked' };

      // Act
      const inserted = RowStructure.insertCopies(QUESTS, rows, [ picked ], 1, copyQuest);

      // Assert
      expect(inserted.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'b_copy', 'b' ]);
      expect(inserted.rows[ 1 ].name)
        .toBe('picked');
      expect(inserted.addedKey)
        .toBe('b_copy');
    });

    it('holds an index past the end at the end', () =>
    {
      // Arrange
      const rows = questsOf([ 'a' ]);

      // Act
      const inserted = RowStructure.insertCopies(QUESTS, rows, [ rows[ 0 ] ], 9, copyQuest);

      // Assert
      expect(inserted.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'a_copy' ]);
    });

    it('puts numbered copies on the end whatever index it is given', () =>
    {
      // Arrange- an index in the middle, which a numbered list cannot honor.
      const rows = tableOf([ 'Jerald', 'Rupert' ]);

      // Act
      const inserted = RowStructure.insertCopies(NUMBERED, rows, [ rows[ 0 ] ], 0, (row, id) => ({ ...row, id: Number(id) }));

      // Assert
      expect(inserted.rows.map((row) => `${row.id}: ${row.name}`))
        .toEqual([ '1: Jerald', '2: Rupert', '3: Jerald' ]);
    });

    it('numbers several copies on the end in order, reporting the first', () =>
    {
      // Arrange- copies of the first two of three rows, as Clone makes them of a run.
      const rows = tableOf([ 'Jerald', 'Rupert', 'Yelena' ]);

      // Act
      const inserted = RowStructure.insertCopies(NUMBERED, rows, [ rows[ 0 ], rows[ 1 ] ], 2,
        (row, id) => ({ ...row, id: Number(id) }));

      // Assert
      expect(inserted.rows.map((row) => `${row.id}: ${row.name}`))
        .toEqual([ '1: Jerald', '2: Rupert', '3: Yelena', '4: Jerald', '5: Rupert' ]);
      expect(inserted.addedKey)
        .toBe(4);
    });

    it('gives no two keyed copies the same key, minting past keys already taken', () =>
    {
      // Arrange- a run of two quests copied in right after itself, one clone key already taken.
      const rows = questsOf([ 'bera', 'bera_copy', 'yelena' ]);

      // Act
      const inserted = RowStructure.insertCopies(QUESTS, rows, [ rows[ 0 ], rows[ 1 ] ], 2, copyQuest);

      // Assert- "bera" copies to "bera_copy2", since "bera_copy" is taken; "bera_copy" copies to "bera_copy_copy".
      expect(inserted.rows.map((quest) => quest.key))
        .toEqual([ 'bera', 'bera_copy', 'bera_copy2', 'bera_copy_copy', 'yelena' ]);
      expect(inserted.addedKey)
        .toBe('bera_copy2');
    });

    it('mints each keyed copy against the copies made before it', () =>
    {
      // Arrange- a list whose clone seed always lands on the same key, so the second copy must count the first.
      const sameSeed: KeyedIdentity<Quest> = { ...QUESTS, cloneSeed: () => 'copy' };
      const rows = questsOf([ 'a', 'b' ]);

      // Act
      const inserted = RowStructure.insertCopies(sameSeed, rows, [ rows[ 0 ], rows[ 1 ] ], 2, copyQuest);

      // Assert
      expect(inserted.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'b', 'copy', 'copy2' ]);
    });
  });

  describe('canDelete', () =>
  {
    it('lets a numbered run go when it ends on the last row', () =>
    {
      // Arrange- the last two of four rows.
      const indices = [ 2, 3 ];

      // Act
      const allowed = RowStructure.canDelete(NUMBERED, 4, indices);

      // Assert
      expect(allowed)
        .toBe(true);
    });

    it('keeps a numbered run that stops one short of the last row', () =>
    {
      // Arrange- the near miss: the two rows just above the last.
      const indices = [ 1, 2 ];

      // Act
      const allowed = RowStructure.canDelete(NUMBERED, 4, indices);

      // Assert
      expect(allowed)
        .toBe(false);
    });

    it('lets a keyed run go from the middle', () =>
    {
      // Arrange
      const indices = [ 1, 2 ];

      // Act
      const allowed = RowStructure.canDelete(QUESTS, 4, indices);

      // Assert
      expect(allowed)
        .toBe(true);
    });

    it('has nothing to delete when nothing is selected', () =>
    {
      // Arrange- an empty selection, on a keyed list that would otherwise allow anything.
      const indices: number[] = [];

      // Act
      const allowed = RowStructure.canDelete(QUESTS, 4, indices);

      // Assert
      expect(allowed)
        .toBe(false);
    });
  });

  describe('delete', () =>
  {
    it('shows the row that slid into the place of the first one deleted', () =>
    {
      // Arrange- the middle two of four quests.
      const rows = questsOf([ 'a', 'b', 'c', 'd' ]);

      // Act
      const deleted = RowStructure.delete(rows, [ 1, 2 ]);

      // Assert
      expect(deleted.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'd' ]);
      expect(deleted.selectIndex)
        .toBe(1);
    });

    it('shows the new last row when the run took the end', () =>
    {
      // Arrange
      const rows = tableOf([ 'Jerald', 'Rupert', 'Yelena' ]);

      // Act
      const deleted = RowStructure.delete(rows, [ 2 ]);

      // Assert
      expect(deleted.selectIndex)
        .toBe(1);
    });

    it('shows nothing once the list is empty', () =>
    {
      // Arrange
      const rows = questsOf([ 'only' ]);

      // Act
      const deleted = RowStructure.delete(rows, [ 0 ]);

      // Assert
      expect(deleted.rows)
        .toEqual([]);
      expect(deleted.selectIndex)
        .toBe(-1);
    });

    it('leaves every row outside the run the very same object', () =>
    {
      // Arrange
      const rows = questsOf([ 'a', 'b', 'c' ]);

      // Act
      const deleted = RowStructure.delete(rows, [ 1 ]);

      // Assert
      expect(deleted.rows[ 0 ])
        .toBe(rows[ 0 ]);
      expect(deleted.rows[ 1 ])
        .toBe(rows[ 2 ]);
    });
  });

  describe('canMove', () =>
  {
    it('lets a run in the middle move up', () =>
    {
      // Arrange
      const indices = [ 1, 2 ];

      // Act
      const allowed = RowStructure.canMove(4, indices, -1);

      // Assert
      expect(allowed)
        .toBe(true);
    });

    it('keeps the first row from moving up', () =>
    {
      // Arrange
      const indices = [ 0 ];

      // Act
      const allowed = RowStructure.canMove(4, indices, -1);

      // Assert
      expect(allowed)
        .toBe(false);
    });

    it('keeps a run ending on the last row from moving down', () =>
    {
      // Arrange
      const indices = [ 2, 3 ];

      // Act
      const allowed = RowStructure.canMove(4, indices, 1);

      // Assert
      expect(allowed)
        .toBe(false);
    });

    it('has nothing to move when nothing is selected', () =>
    {
      // Arrange
      const indices: number[] = [];

      // Act
      const allowed = RowStructure.canMove(4, indices, 1);

      // Assert
      expect(allowed)
        .toBe(false);
    });
  });

  describe('moveTo', () =>
  {
    it('lands the block\'s first row at the target in the new list', () =>
    {
      // Arrange- "b" and "c" moved to the end.
      const rows = questsOf([ 'a', 'b', 'c', 'd', 'e' ]);

      // Act
      const moved = RowStructure.moveTo(rows, [ 1, 2 ], 3);

      // Assert
      expect(moved.rows.map((quest) => quest.key))
        .toEqual([ 'a', 'd', 'e', 'b', 'c' ]);
      expect([ moved.first, moved.last ])
        .toEqual([ 3, 4 ]);
    });

    it('holds a target past the end at the end, so the block lands whole', () =>
    {
      // Arrange
      const rows = questsOf([ 'a', 'b', 'c' ]);

      // Act
      const moved = RowStructure.moveTo(rows, [ 0 ], 99);

      // Assert
      expect(moved.rows.map((quest) => quest.key))
        .toEqual([ 'b', 'c', 'a' ]);
    });

    it('holds a target before the start at the start', () =>
    {
      // Arrange
      const rows = questsOf([ 'a', 'b', 'c' ]);

      // Act
      const moved = RowStructure.moveTo(rows, [ 2 ], -5);

      // Assert
      expect(moved.rows.map((quest) => quest.key))
        .toEqual([ 'c', 'a', 'b' ]);
    });
  });

  describe('targetForGap', () =>
  {
    it('takes a gap above the run as the target itself', () =>
    {
      // Arrange- rows 2 and 3 dropped in the gap before row 0.
      const indices = [ 2, 3 ];

      // Act
      const target = RowStructure.targetForGap(indices, 0);

      // Assert
      expect(target)
        .toBe(0);
    });

    it('counts the run\'s own rows out of a gap below it', () =>
    {
      // Arrange- rows 0 and 1 dropped in the gap after row 4, of five rows.
      const indices = [ 0, 1 ];

      // Act
      const target = RowStructure.targetForGap(indices, 5);

      // Assert- three rows remain ahead of the block.
      expect(target)
        .toBe(3);
    });

    it('leaves the run where it was when dropped inside itself', () =>
    {
      // Arrange- rows 1 to 3, dropped in the gap between rows 2 and 3.
      const indices = [ 1, 2, 3 ];

      // Act
      const target = RowStructure.targetForGap(indices, 3);

      // Assert
      expect(target)
        .toBe(1);
    });

    it('leaves the run where it was when dropped right against its lower end', () =>
    {
      // Arrange- rows 1 and 2, dropped in the gap just below row 2.
      const indices = [ 1, 2 ];

      // Act
      const target = RowStructure.targetForGap(indices, 3);

      // Assert
      expect(target)
        .toBe(1);
    });
  });
});
