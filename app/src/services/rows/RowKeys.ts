/**
 * What a keyed list knows each of its rows by: a string key, or a number such as a JABS team's id.
 */
type RowKey = string | number;

/**
 * How many letters there are to count with, when a key may hold letters alone.
 */
const ALPHABET_SIZE = 26;

/**
 * The character code of the first letter, which the letters-only count counts up from.
 */
const FIRST_LETTER = 'a'.charCodeAt(0);

/**
 * Mints the keys a keyed list gives the rows the list tools add and clone, so a new row can never take over a key
 * something in the project already points at.
 *
 * Every rule here hands back the seed itself when nothing in the list uses it, and only then reaches for a suffix.
 * That keeps the first key readable ("newQuest"), and it is the rule the Omnipedia and Tag Lines boards minted their
 * keys by before the list tools existed, so their keys come out the same as they always have.
 */
class RowKeys
{
  /**
   * The seed when nothing uses it, otherwise the seed followed by 2, then 3, and so on: "newType", "newType2".
   * @param {string} seed The key to start from.
   * @param {ReadonlySet<RowKey>} taken Every key the list already uses.
   * @returns {string} A key nothing in the list uses.
   */
  static unique(seed: string, taken: ReadonlySet<RowKey>): string
  {
    // the plain seed reads best, so it wins whenever it is free.
    if (taken.has(seed) === false)
    {
      return seed;
    }

    // otherwise count up from two, the way a second copy of anything is numbered.
    let suffix = 2;
    while (taken.has(`${seed}${suffix}`))
    {
      suffix += 1;
    }

    return `${seed}${suffix}`;
  }

  /**
   * The seed when nothing uses it, otherwise the seed followed by "b", then "c", on to "z", then "aa": for a list
   * whose keys may hold letters alone, such as the food groups, whose tag reads letters and stops at the first digit.
   * @param {string} seed The key to start from, itself letters only.
   * @param {ReadonlySet<RowKey>} taken Every key the list already uses.
   * @returns {string} A letters-only key nothing in the list uses.
   */
  static uniqueLetters(seed: string, taken: ReadonlySet<RowKey>): string
  {
    // the plain seed reads best, so it wins whenever it is free.
    if (taken.has(seed) === false)
    {
      return seed;
    }

    // otherwise count up from "b", standing in for the 2 the numbered rule starts at.
    let count = 2;
    while (taken.has(`${seed}${RowKeys.#letters(count)}`))
    {
      count += 1;
    }

    return `${seed}${RowKeys.#letters(count)}`;
  }

  /**
   * One more than the highest number the list uses, or zero for a list that uses none: how JABS teams are numbered,
   * since a team is named by its own id rather than by its place in the list.
   * @param {ReadonlySet<RowKey>} taken Every key the list already uses.
   * @returns {number} A number nothing in the list uses.
   */
  static nextNumber(taken: ReadonlySet<RowKey>): number
  {
    // only the numbers count; a list keyed by number holds nothing else.
    const numbers = [ ...taken ].filter((key): key is number => typeof key === 'number');
    if (numbers.length === 0)
    {
      return 0;
    }

    return Math.max(...numbers) + 1;
  }

  /**
   * The seed a clone's key starts from: the original key with "_copy" after it, so "slime" clones to "slime_copy".
   * @param {RowKey} key The key of the row being cloned.
   * @returns {string} The seed for the clone's key.
   */
  static cloneSeed(key: RowKey): string
  {
    return `${key}_copy`;
  }

  /**
   * Counts in letters, the way spreadsheet columns do: 1 is "a", 26 is "z", 27 is "aa".
   * @param {number} count The count, from one up.
   * @returns {string} The count in letters.
   */
  static #letters(count: number): string
  {
    // peel off one letter at a time from the right, the way any number is written out in a base.
    let remaining = count;
    let letters = '';
    while (remaining > 0)
    {
      const digit = (remaining - 1) % ALPHABET_SIZE;
      letters = `${String.fromCharCode(FIRST_LETTER + digit)}${letters}`;
      remaining = Math.floor((remaining - 1) / ALPHABET_SIZE);
    }

    return letters;
  }
}

export type { RowKey };
export { RowKeys };
