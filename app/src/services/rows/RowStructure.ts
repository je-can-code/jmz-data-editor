import { type RowIdentity, RowIdentities } from '@services/rows/RowIdentity.ts';
import type { RowKey } from '@services/rows/RowKeys.ts';

/**
 * Rows added to a list, and the number or key of the first of them, which the list tools select once the edit has
 * landed.
 */
type RowsAdded<TModel> = {
  rows: TModel[];
  addedKey: RowKey;
};

/**
 * Rows deleted from a list, and the index of the row to show afterwards: the row that slid into the place of the first
 * one deleted, or the new last row, or -1 when the list is now empty.
 */
type RowsDeleted<TModel> = {
  rows: TModel[];
  selectIndex: number;
};

/**
 * Rows moved as a block, and where the block now starts and ends, so it can stay selected as a run.
 */
type RowsMoved<TModel> = {
  rows: TModel[];
  first: number;
  last: number;
};

/**
 * What a list's own check on a Delete says: `refuse` stops the Delete and shows why; `warn` lets it go ahead and shows
 * the warning instead of the usual message.
 */
type DeleteCheck = {
  refuse?: string;
  warn?: string;
};

/**
 * Plans the edits that change a list's shape- Add, Clone, Delete and Move- for both kinds of list, deciding where rows
 * go and what they are known by, without touching anything.
 *
 * Every planner works on the list it is handed and hands back a new one, leaving the old list and every row it does
 * not change exactly as they were. The list tools call them from inside a React state updater, on the list React hands
 * the updater, for the reason {@link patchAt} gives: an edit built from the list a board last drew can quietly undo
 * one made since.
 *
 * The selection a planner acts on is a run, as {@link RowSelector.indices} lists it: indices in order, with no gaps.
 */
class RowStructure
{
  /**
   * Adds one new row. A numbered list adds it at the end, numbered next, since a row's number is its place and only
   * the end has a free place. A keyed list adds it right after the given row, or first when there is none, under a key
   * nothing in the list uses.
   *
   * A numbered list's next number is one more than its row count, which holds because every RPG Maker table numbers
   * its rows by their place.
   * @param {RowIdentity<TModel>} identity How the list knows its rows.
   * @param {readonly TModel[]} rows The list as it stands right now.
   * @param {number} afterIndex The row a keyed list adds after, or -1 to add first; a numbered list ignores it.
   * @param {RowKey} seed The seed for a keyed list's new key; a numbered list ignores it.
   * @param {(key: RowKey) => TModel} create Builds the new row under the number or key it is given.
   * @returns {RowsAdded<TModel>} The new list, and the new row's number or key.
   */
  static add<TModel extends object>(
    identity: RowIdentity<TModel>,
    rows: readonly TModel[],
    afterIndex: number,
    seed: RowKey,
    create: (key: RowKey) => TModel,
  ): RowsAdded<TModel>
  {
    // a numbered row only ever goes on the end, under the next number.
    if (identity.kind === 'numbered')
    {
      const id = rows.length + 1;
      return {
        rows: [ ...rows, create(id) ],
        addedKey: id,
      };
    }

    // a keyed row goes right after the row given, under a key nothing else uses.
    const key = identity.mintKey(seed, RowIdentities.takenKeys(identity, rows));
    const insertAt = RowStructure.#insertionAfter(afterIndex, rows.length);
    return {
      rows: rows.toSpliced(insertAt, 0, create(key)),
      addedKey: key,
    };
  }

  /**
   * Inserts copies of the rows given, which need not come from this list's run: the shared half of Clone, and how a
   * list's own extra item adds copies, such as SDP's "Clone from...", which copies a panel picked in a dialog. A
   * numbered list adds the copies at the end, numbered next. A keyed list adds them at the index given, each under a
   * key minted from its original's key, and no two copies ever share one.
   * @param {RowIdentity<TModel>} identity How the list knows its rows.
   * @param {readonly TModel[]} rows The list as it stands right now.
   * @param {readonly TModel[]} sources The rows to copy, in order.
   * @param {number} atIndex Where a keyed list's copies start, held inside the list; a numbered list ignores it.
   * @param {(row: TModel, key: RowKey) => TModel} copy Builds a deep copy of a row under the number or key it is given.
   * @returns {RowsAdded<TModel>} The new list, and the first copy's number or key.
   */
  static insertCopies<TModel extends object>(
    identity: RowIdentity<TModel>,
    rows: readonly TModel[],
    sources: readonly TModel[],
    atIndex: number,
    copy: (row: TModel, key: RowKey) => TModel,
  ): RowsAdded<TModel>
  {
    // numbered copies go on the end, each under the next number in turn.
    if (identity.kind === 'numbered')
    {
      const copies = sources.map((source, offset) => copy(source, rows.length + 1 + offset));
      return {
        rows: [ ...rows, ...copies ],
        addedKey: rows.length + 1,
      };
    }

    // keyed copies each mint a key, counting the keys of the copies made before them as taken too.
    const taken = RowIdentities.takenKeys(identity, rows);
    const copies = sources.map((source) =>
    {
      const seed = RowIdentities.cloneSeed(identity, identity.keyOf(source));
      const key = identity.mintKey(seed, taken);
      taken.add(key);
      return copy(source, key);
    });

    // the copies go in at the index given, held inside the list.
    const insertAt = Math.min(Math.max(atIndex, 0), rows.length);
    return {
      rows: rows.toSpliced(insertAt, 0, ...copies),
      addedKey: identity.keyOf(copies[ 0 ]),
    };
  }

  /**
   * Determines whether the selected rows can be deleted. A keyed list's rows can go from anywhere. A numbered list's
   * rows can only go from the end: deleting from the middle would slide every row below up one place, and everything
   * in the project pointing at those rows by number would quietly point at the wrong ones.
   * @param {RowIdentity<TModel>} identity How the list knows its rows.
   * @param {number} rowCount How many rows the list holds.
   * @param {readonly number[]} indices The selected run, in order.
   * @returns {boolean} True when the run may be deleted.
   */
  static canDelete<TModel extends object>(
    identity: RowIdentity<TModel>,
    rowCount: number,
    indices: readonly number[],
  ): boolean
  {
    // nothing selected is nothing to delete.
    if (indices.length === 0)
    {
      return false;
    }

    // a numbered run has to end on the very last row.
    return identity.kind === 'keyed' || Math.max(...indices) === rowCount - 1;
  }

  /**
   * Deletes the selected rows, and picks the row to show afterwards: the one that slid into the place of the first row
   * deleted, or the new last row when the run reached the end, or none at all when the list is now empty.
   * @param {readonly TModel[]} rows The list as it stands right now.
   * @param {readonly number[]} indices The run being deleted, in order.
   * @returns {RowsDeleted<TModel>} The new list, and the index to show.
   */
  static delete<TModel>(rows: readonly TModel[], indices: readonly number[]): RowsDeleted<TModel>
  {
    // keep every row outside the run.
    const deleted = new Set(indices);
    const kept = rows.filter((_row, index) => deleted.has(index) === false);

    // an emptied list shows nothing.
    if (kept.length === 0)
    {
      return {
        rows: kept,
        selectIndex: -1,
      };
    }

    // otherwise show the row now sitting where the run began, or the last row when the run took the end.
    return {
      rows: kept,
      selectIndex: Math.min(Math.min(...indices), kept.length - 1),
    };
  }

  /**
   * Determines whether the selected rows can move a step without leaving the list.
   * @param {number} rowCount How many rows the list holds.
   * @param {readonly number[]} indices The selected run, in order.
   * @param {number} step -1 to move up, 1 to move down.
   * @returns {boolean} True when the whole run still fits after the step.
   */
  static canMove(rowCount: number, indices: readonly number[], step: number): boolean
  {
    // nothing selected has nowhere to go.
    if (indices.length === 0)
    {
      return false;
    }

    return Math.min(...indices) + step >= 0 && Math.max(...indices) + step < rowCount;
  }

  /**
   * Moves the selected rows as one block so its first row lands at the given index of the new list: one row away for
   * Move up and Move down, or anywhere for a drag. A target past either end is held at that end, so the block always
   * lands whole.
   * @param {readonly TModel[]} rows The list as it stands right now.
   * @param {readonly number[]} indices The run being moved, in order.
   * @param {number} targetIndex Where the block's first row lands, counted in the new list.
   * @returns {RowsMoved<TModel>} The new list, and where the run now starts and ends.
   */
  static moveTo<TModel>(rows: readonly TModel[], indices: readonly number[], targetIndex: number): RowsMoved<TModel>
  {
    // lift the block out, leaving the rest of the list closed up behind it.
    const first = Math.min(...indices);
    const last = Math.max(...indices);
    const block = rows.slice(first, last + 1);
    const rest = [ ...rows.slice(0, first), ...rows.slice(last + 1) ];

    // set it back down at the target, held inside the list.
    const landing = Math.min(Math.max(targetIndex, 0), rest.length);
    return {
      rows: [ ...rest.slice(0, landing), ...block, ...rest.slice(landing) ],
      first: landing,
      last: landing + block.length - 1,
    };
  }

  /**
   * Turns the place a dragged run is dropped- a gap between two rows of the list as it stood, from 0 before the first
   * row to the row count after the last- into the target {@link moveTo} takes. A drop inside the run itself, or right
   * against either of its ends, leaves the run where it was.
   * @param {readonly number[]} indices The run being dragged, in order.
   * @param {number} gap The gap the run was dropped in.
   * @returns {number} Where the run's first row lands, counted in the new list.
   */
  static targetForGap(indices: readonly number[], gap: number): number
  {
    const first = Math.min(...indices);
    const last = Math.max(...indices);

    // a gap above the run is the target as it is.
    if (gap <= first)
    {
      return gap;
    }

    // a gap below the run counts the run's own rows out of the way first.
    if (gap > last)
    {
      return gap - (last - first + 1);
    }

    // a gap inside the run leaves it where it was.
    return first;
  }

  /**
   * The index a row added after a given row lands at, held inside the list.
   * @param {number} afterIndex The row to add after, or -1 to add first.
   * @param {number} rowCount How many rows the list holds.
   * @returns {number} The index the new row takes.
   */
  static #insertionAfter(afterIndex: number, rowCount: number): number
  {
    return Math.min(Math.max(afterIndex + 1, 0), rowCount);
  }
}

export type { DeleteCheck, RowsAdded, RowsDeleted, RowsMoved };
export { RowStructure };
