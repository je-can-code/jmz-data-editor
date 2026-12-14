/**
 * The ways a list cleans a key as it is typed, for the lists whose keys reach the game through a tag that reads only
 * some characters. Each is exactly the expression its list has always used, so a key the game would ignore is refused
 * as it is typed rather than accepted here and silently dropped in game.
 */
class KeyNormalizers
{
  /**
   * Keeps letters, digits and underscores, lowercased: ingredient types and knowledge.
   * @param {string} typed What was typed.
   * @returns {string} The cleaned key.
   */
  static word(typed: string): string
  {
    return typed
      .replace(/[^\w]/g, '')
      .toLowerCase();
  }

  /**
   * Keeps letters, digits, underscores and hyphens, lowercased: professions and knowledge exchanges.
   * @param {string} typed What was typed.
   * @returns {string} The cleaned key.
   */
  static wordOrHyphen(typed: string): string
  {
    return typed
      .replace(/[^\w-]/g, '')
      .toLowerCase();
  }

  /**
   * Keeps letters, digits, underscores, dots and hyphens, lowercased: quest objectives, whose key the quest tags and
   * commands read in exactly those characters.
   * @param {string} typed What was typed.
   * @returns {string} The cleaned key.
   */
  static wordDotOrHyphen(typed: string): string
  {
    return typed
      .replace(/[^\w.-]/g, '')
      .toLowerCase();
  }

  /**
   * Keeps letters alone, lowercased: food groups, whose tag takes letters only.
   * @param {string} typed What was typed.
   * @returns {string} The cleaned key.
   */
  static letters(typed: string): string
  {
    return typed
      .replace(/[^a-zA-Z]/g, '')
      .toLowerCase();
  }
}

/**
 * One list that cleans its keys: the seed its new rows' keys are minted from, and how a typed key is cleaned. A minted
 * key must come out of the cleaning unchanged, which is why every seed here is already clean.
 */
type CleanKeyList = {
  readonly seed: string;
  readonly normalize: (typed: string) => string;
};

/**
 * Every list that cleans its keys, with its seed beside its cleaning, so the two are tested together.
 */
const CLEAN_KEY_LISTS = {
  ingredientTypes: { seed: 'newtype', normalize: KeyNormalizers.word },
  professions: { seed: 'newprofession', normalize: KeyNormalizers.wordOrHyphen },
  knowledge: { seed: 'newknowledge', normalize: KeyNormalizers.word },
  exchanges: { seed: 'newexchange', normalize: KeyNormalizers.wordOrHyphen },
  foodGroups: { seed: 'newgroup', normalize: KeyNormalizers.letters },
  objectives: { seed: 'new-objective', normalize: KeyNormalizers.wordDotOrHyphen },
} as const satisfies Record<string, CleanKeyList>;

export { CLEAN_KEY_LISTS, KeyNormalizers };
export type { CleanKeyList };
