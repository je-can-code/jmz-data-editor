import { NUMBERED, type RowIdentity, RowIdentities } from '@services/rows/RowIdentity.ts';

/**
 * The marker every copy carries, so a paste can tell rows copied out of a board apart from any other text that
 * happens to be sitting on the clipboard.
 */
const ROW_CLIPBOARD_FORMAT = 'jmz-data-editor/rows';

/**
 * A database row as it is written to disk. Whatever else it holds, it has an id, and the id is its place in its
 * table.
 */
type DatabaseRow = {
  id: number;
};

/**
 * One copied row as it comes back off the clipboard: parsed JSON, an object of named fields. A database table's row
 * carries the id that was its place in its table; a config list's row may carry none.
 */
type CopiedRow = {
  [ field: string ]: unknown;
  id?: number;
};

/**
 * Rows copied out of one list, in the shape they travel on the clipboard: the marker, the list they came from, and
 * the rows themselves exactly as the list writes them to disk. A database table names itself by its file name; a
 * config list by its file name and the list inside it, such as `config.quest.json#quests`.
 */
type CopiedRows = {
  format: typeof ROW_CLIPBOARD_FORMAT;
  table: string;
  rows: CopiedRow[];

  /**
   * What the list the rows came from is called ("Quests"), so a paste another list refuses can say so in words. A
   * copy made before lists carried labels has none, and the table's file name stands in.
   */
  label?: string;
};

/**
 * A paste that goes ahead: the copied rows land on consecutive rows starting at {@link startIndex}, already cut
 * down to the rows that fit before the table ends.
 */
type RowPasteWrite = {
  outcome: 'paste';

  /**
   * The index of the first row written over.
   */
  startIndex: number;

  /**
   * The copied rows that fit, in the order they land.
   */
  rows: CopiedRow[];

  /**
   * How many copied rows fell past the end of the table and were left out.
   */
  droppedCount: number;
};

/**
 * What a paste would do, decided before anything is written. It goes ahead, or it is refused because the
 * clipboard holds no copied rows, because the rows came from a different table, or because there is no row to
 * paste onto.
 */
type RowPastePlan =
  | RowPasteWrite
  | { outcome: 'not-rows' }
  | { outcome: 'other-table'; table: string; label?: string }
  | { outcome: 'no-target' };

/**
 * Whole-row copy and paste for the editor's lists, the way RPG Maker MZ's own database does it.
 *
 * A copy puts the selected rows on the system clipboard as JSON, marked with the list they came from, so a
 * paste works between two editor windows as well as inside one. A paste lands the copied rows on consecutive
 * rows starting at the one selected. Each row written over takes the copied row's content and keeps its own id,
 * because a row's id is its place in its table and everything else in the project points at it; a row of a
 * keyed list keeps its own key the same way (see {@link RowIdentity}). A paste never grows a list: rows that
 * would fall past its end are left out. And rows copied from one list are refused by any other, because a skill
 * pasted onto an item would be a row the item table cannot read.
 */
class RowClipboard
{
  /**
   * Builds the clipboard text for rows copied out of a list.
   * @param {string} table The list the rows were copied from: a table's file name, or a config list's id.
   * @param {TRow[]} rows The copied rows, exactly as the list writes them to disk.
   * @param {string | undefined} label What the list is called, for another list's refusal to name; left out for a
   * database table, whose file name says it.
   * @returns {string} The JSON text to put on the clipboard.
   */
  static copy<TRow extends object>(table: string, rows: TRow[], label?: string): string
  {
    // mark the rows with the list they belong to, so a paste can refuse them anywhere else.
    const copied = {
      format: ROW_CLIPBOARD_FORMAT,
      table,
      rows,
      ...(label === undefined
        ? {}
        : { label }),
    };

    // indent it, so rows pasted into a text editor by hand are still readable.
    return JSON.stringify(copied, null, 2);
  }

  /**
   * Reads copied rows back out of clipboard text. The clipboard can hold anything at all- a note, a formula,
   * rows copied from another table- so the text is checked for the marker and the shape of copied rows before
   * any of it is trusted.
   * @param {string} text The text on the clipboard.
   * @returns {CopiedRows | null} The copied rows, or null when the text is not rows copied out of a board.
   */
  static read(text: string): CopiedRows | null
  {
    // turn away text that is not JSON at all, which cannot be copied rows.
    let parsed: unknown;
    try
    {
      parsed = JSON.parse(text);
    }
    catch
    {
      return null;
    }

    // turn away JSON without the marker and the shape of copied rows, which is somebody else's.
    if (RowClipboard.#isCopiedRows(parsed) === false)
    {
      return null;
    }

    return parsed as CopiedRows;
  }

  /**
   * Decides what pasting clipboard text onto a list would write, without writing it. The rows land on
   * consecutive rows starting at the one given, and any that would fall past the end of the list are left out
   * rather than growing it.
   * @param {string} text The text on the clipboard.
   * @param {string} table The list being pasted into: a table's file name, or a config list's id.
   * @param {number} rowCount How many rows that list holds.
   * @param {number} startIndex The index of the row the paste starts at.
   * @returns {RowPastePlan} The paste to make, or why there is none.
   */
  static plan(text: string, table: string, rowCount: number, startIndex: number): RowPastePlan
  {
    // refuse anything that is not copied rows, since there is nothing in it to paste.
    const copied = RowClipboard.read(text);
    if (copied === null)
    {
      return { outcome: 'not-rows' };
    }

    // refuse rows from another list, which this one cannot read, carrying the other list's name when the copy has one.
    if (copied.table !== table)
    {
      return {
        outcome: 'other-table',
        table: copied.table,
        ...(typeof copied.label === 'string'
          ? { label: copied.label }
          : {}),
      };
    }

    // refuse a start that is not a row of this table.
    if (startIndex < 0 || startIndex >= rowCount)
    {
      return { outcome: 'no-target' };
    }

    // keep only the rows that fit between the start and the end of the table.
    const room = rowCount - startIndex;
    const rows = copied.rows.slice(0, room);

    return {
      outcome: 'paste',
      startIndex,
      rows,
      droppedCount: copied.rows.length - rows.length,
    };
  }

  /**
   * Writes a planned paste into a board's rows. Each row written over becomes the copied row with its own id, or
   * its own key, kept; every other row is handed back exactly as it was. The list comes back the same length it
   * went in, so a paste can never grow a list, even one that changed between planning the paste and writing it.
   *
   * Call it from inside a React state updater, against the list React hands the updater, for the same reason
   * {@link patchAt} asks for it: an edit built from the list the board last drew can undo one made since.
   * @param {TModel[]} list The board's rows as they stand right now.
   * @param {RowPasteWrite} plan The paste to write, from {@link plan}.
   * @param {(row: TRow) => TModel} fromRow Builds a board row out of a row as the list writes it to disk.
   * @param {RowIdentity<TRow>} identity How the list knows its rows; a database table's numbering when left out.
   * @returns {TModel[]} A new list holding the pasted rows, and every other row exactly as it was.
   */
  static apply<TModel extends object, TRow extends object>(
    list: TModel[],
    plan: RowPasteWrite,
    fromRow: (row: TRow) => TModel,
    identity: RowIdentity<TRow> = NUMBERED,
  ): TModel[]
  {
    return list.map((entry, index) =>
    {
      // leave every row outside the pasted run exactly as it was.
      const offset = index - plan.startIndex;
      if (offset < 0 || offset >= plan.rows.length)
      {
        return entry;
      }

      // take the copied row's content, but keep this row's own id or key. treat it as this list's shape, since
      // only this list's own rows are ever written under this list's marker.
      const pasted = RowIdentities.keep(identity, entry, plan.rows[ offset ]);

      return fromRow(pasted);
    });
  }

  /**
   * Determines whether a paste writes over a given row. A row written over keeps its id, so anything a board
   * resets only when the id changes- formulas typed but not yet applied, a drop picked out of a list- would
   * outlive the paste and could later be written over the pasted content; a board asks this to know when to
   * start that state over.
   * @param {RowPasteWrite} plan The paste, from {@link plan}.
   * @param {number} index The index of the row in question.
   * @returns {boolean} True when the paste lands a copied row on that row.
   */
  static writesOver(plan: RowPasteWrite, index: number): boolean
  {
    return index >= plan.startIndex && index < plan.startIndex + plan.rows.length;
  }

  /**
   * Determines whether parsed clipboard JSON is rows copied out of a board: the marker, a table, and at least
   * one row, every one of them an object.
   * @param {unknown} value The parsed clipboard JSON.
   * @returns {boolean} True when it has the shape of copied rows.
   */
  static #isCopiedRows(value: unknown): boolean
  {
    // turn away anything but an object, which copied rows always are.
    if (RowClipboard.#isObject(value) === false)
    {
      return false;
    }

    // require the marker, the table the rows came from, and at least one row.
    const { format, table, rows } = value as Record<string, unknown>;
    if (format !== ROW_CLIPBOARD_FORMAT || typeof table !== 'string')
    {
      return false;
    }

    if (Array.isArray(rows) === false || rows.length === 0)
    {
      return false;
    }

    // require every row to be an object, so it can take on the id of the row it lands on.
    return rows.every((row) => RowClipboard.#isObject(row));
  }

  /**
   * Determines whether a parsed JSON value is an object with named fields, rather than a plain value, null, or
   * a list.
   * @param {unknown} value The parsed JSON value.
   * @returns {boolean} True when it is an object with named fields.
   */
  static #isObject(value: unknown): boolean
  {
    return typeof value === 'object' && value !== null && Array.isArray(value) === false;
  }
}

export type { CopiedRow, CopiedRows, DatabaseRow, RowPastePlan, RowPasteWrite };
export { ROW_CLIPBOARD_FORMAT, RowClipboard };
