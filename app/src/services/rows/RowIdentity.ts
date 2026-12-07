import { type RowKey, RowKeys } from '@services/rows/RowKeys.ts';

/**
 * An RPG Maker database table, such as Actors.json or Skills.json. A row's id is its place in the table, and the rest
 * of the project, from troops to drops to notes like `<passive:[250]>`, points at rows by that number. So a row keeps
 * its id through every paste and clear, and rows are only ever added or deleted at the end.
 */
type NumberedIdentity = {
  kind: 'numbered';
};

/**
 * One of the editor's own config lists, such as the quests or the SDP panels. A row carries a key, and everything
 * points at the key, so the list's order is only order: rows can be added, moved and deleted anywhere. The pieces
 * here are what the list tools need to know about the key, and each list supplies its own.
 */
type KeyedIdentity<TRow extends object> = {
  kind: 'keyed';

  /**
   * Reads a row's key.
   */
  keyOf: (row: TRow) => RowKey;

  /**
   * Hands back a copy of a row under another key, leaving the row it was given as it was.
   */
  withKey: (row: TRow, key: RowKey) => TRow;

  /**
   * Mints a key nothing in the list uses, from a seed: usually {@link RowKeys.unique}, with a list's own rule where its
   * keys are narrower, such as the food groups' letters-only keys.
   */
  mintKey: (seed: RowKey, taken: ReadonlySet<RowKey>) => RowKey;

  /**
   * The seed a clone's key is minted from; {@link RowKeys.cloneSeed} when left out.
   */
  cloneSeed?: (key: RowKey) => RowKey;
};

/**
 * How a list knows its rows: by their place, for a database table, or by a key, for a config list.
 */
type RowIdentity<TRow extends object> = NumberedIdentity | KeyedIdentity<TRow>;

/**
 * A row as a numbered list keeps it: whatever else it holds, it has the id that is its place in its table.
 */
type NumberedRow = {
  id: number;
};

/**
 * The identity of every RPG Maker database table.
 */
const NUMBERED: NumberedIdentity = { kind: 'numbered' };

/**
 * The identity of a config list whose rows carry a string key in a field named `key`, which is most of them: quests,
 * recipes, panels, pages and the rest. A new key follows the shared rule, {@link RowKeys.unique}, and a clone's seed
 * the shared {@link RowKeys.cloneSeed}.
 * @returns {KeyedIdentity<TRow>} The identity.
 */
const keyedByKey = <TRow extends { key: string }>(): KeyedIdentity<TRow> =>
{
  return {
    kind: 'keyed',
    keyOf: (row) => row.key,
    withKey: (row, key) => ({ ...row, key: String(key) }),
    mintKey: (seed, taken) => RowKeys.unique(String(seed), taken),
  };
};

/**
 * The identity of a config list whose keys hold letters alone, such as the food groups, whose tag reads letters only.
 * A new key's suffix is letters too ({@link RowKeys.uniqueLetters}), and a clone's seed is the key plus "copy", with
 * no underscore, so no key the tools mint ever holds a character the game would drop.
 * @returns {KeyedIdentity<TRow>} The identity.
 */
const keyedByLetterKey = <TRow extends { key: string }>(): KeyedIdentity<TRow> =>
{
  return {
    ...keyedByKey<TRow>(),
    mintKey: (seed, taken) => RowKeys.uniqueLetters(String(seed), taken),
    cloneSeed: (key) => `${key}copy`,
  };
};

/**
 * Answers the questions the list tools ask of a row's identity, the same way for both kinds of list, so no action has
 * to ask which kind of list it is working on more than once.
 */
class RowIdentities
{
  /**
   * Reads the number or key a row is known by.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {TRow} row The row.
   * @returns {RowKey} The row's id, for a numbered list, or its key.
   */
  static keyOf<TRow extends object>(identity: RowIdentity<TRow>, row: TRow): RowKey
  {
    return identity.kind === 'numbered'
      ? (row as unknown as NumberedRow).id
      : identity.keyOf(row);
  }

  /**
   * Gathers every number or key a list's rows already use, so a new key can be minted around them.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {readonly TRow[]} rows The list's rows.
   * @returns {Set<RowKey>} Every number or key in use.
   */
  static takenKeys<TRow extends object>(identity: RowIdentity<TRow>, rows: readonly TRow[]): Set<RowKey>
  {
    return new Set(rows.map((row) => RowIdentities.keyOf(identity, row)));
  }

  /**
   * Gathers every number or key the list's rows use except one row's own: the keys a key typed into that row must not
   * repeat.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {readonly TRow[]} rows The list's rows.
   * @param {number} ownIndex The row being typed into, whose own key is left out.
   * @returns {Set<RowKey>} Every other row's number or key.
   */
  static otherKeys<TRow extends object>(identity: RowIdentity<TRow>, rows: readonly TRow[], ownIndex: number): Set<RowKey>
  {
    const others = rows.filter((_row, index) => index !== ownIndex);
    return RowIdentities.takenKeys(identity, others);
  }

  /**
   * Gives a row's content the identity of the row it is landing on, which is what a paste and a clear both do: the
   * content changes, and the number or key everything points at stays exactly where it was.
   *
   * A keyed list's board rows are its rows as written to disk, so the row landed on is read with the same key reader.
   * The incoming content is taken to be this list's own shape, since only this list's own rows are ever pasted into
   * it (see {@link RowClipboard.plan}), and a blank row is the list's own by definition.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {object} target The row being written over, as the board holds it.
   * @param {object} incoming The content landing on it, as the list writes rows to disk.
   * @returns {TRow} The incoming content, carrying the target's number or key.
   */
  static keep<TRow extends object>(identity: RowIdentity<TRow>, target: object, incoming: object): TRow
  {
    // a numbered row keeps the id that is its place in its table.
    if (identity.kind === 'numbered')
    {
      return {
        ...incoming,
        id: (target as NumberedRow).id,
      } as TRow;
    }

    // a keyed row keeps the key everything points at.
    return identity.withKey(incoming as TRow, identity.keyOf(target as TRow));
  }

  /**
   * Hands back a copy of a row under the number or key given, which is how a brand-new row and a clone each take the
   * identity minted for them.
   * @param {RowIdentity<TRow>} identity How the list knows its rows.
   * @param {TRow} row The row, as the list writes rows to disk.
   * @param {RowKey} key The id, for a numbered list, or the key.
   * @returns {TRow} A copy of the row under that number or key.
   */
  static withKey<TRow extends object>(identity: RowIdentity<TRow>, row: TRow, key: RowKey): TRow
  {
    return identity.kind === 'numbered'
      ? {
        ...row,
        id: Number(key),
      }
      : identity.withKey(row, key);
  }

  /**
   * The seed a clone of a keyed row mints its key from: the list's own rule when it has one, or else the shared one.
   * @param {KeyedIdentity<TRow>} identity How the list knows its rows.
   * @param {RowKey} key The key of the row being cloned.
   * @returns {RowKey} The seed for the clone's key.
   */
  static cloneSeed<TRow extends object>(identity: KeyedIdentity<TRow>, key: RowKey): RowKey
  {
    return identity.cloneSeed === undefined
      ? RowKeys.cloneSeed(key)
      : identity.cloneSeed(key);
  }
}

export type { KeyedIdentity, NumberedIdentity, NumberedRow, RowIdentity };
export { keyedByKey, keyedByLetterKey, NUMBERED, RowIdentities };
