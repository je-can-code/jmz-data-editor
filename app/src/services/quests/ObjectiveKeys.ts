import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';
import { RowKeys } from '@services/rows/RowKeys.ts';
import OmniObjective = Questopedia.OmniObjective;

/**
 * The characters an objective's key is written in, exactly as J-OMNI-Quests' quest tags read one.
 */
const OBJECTIVE_KEY_FORMAT = /^[\w.-]+$/;

/**
 * The states a quest or an objective can be in. Wherever a quest tag could take a word for either an objective or a
 * state, it reads the state, so a key spelled like one, in any case, could never be named by a tag.
 */
const QUEST_STATE_WORDS: readonly string[] = [ 'inactive', 'active', 'completed', 'failed', 'missed' ];

/**
 * A plain number, signed or not: how objectives were named before they had keys, so a key spelled like one would read
 * as a leftover of the old numbering rather than as a name.
 */
const PLAIN_NUMBER = /^-?\d+$/;

/**
 * What the field says under an objective with no key.
 */
const MISSING_KEY_WARNING = 'Every objective needs a key.';

/**
 * What the field says under a key holding characters the quest tags cannot read.
 */
const CHARACTERS_WARNING = 'Keys use only letters, numbers, dots, dashes and underscores.';

/**
 * What the field says under a key spelled like a quest state.
 */
const STATE_WORD_WARNING = 'Quest states such as "completed" can\'t be used as keys.';

/**
 * What the field says under a key spelled like a plain number.
 */
const PLAIN_NUMBER_WARNING = 'Plain numbers can\'t be used as keys.';

/**
 * Says what is wrong with an objective's key, in an author's words, for the line under its field: a key missing, one
 * holding characters the quest tags cannot read, or one spelled like a quest state or a plain number, which the tags
 * would read as something else. A key two objectives share is left to the field's own warning, which knows the quest's
 * other keys.
 * @param {string} key The key.
 * @returns {string} The warning, or an empty string for a key the game can name an objective by.
 */
const objectiveKeyWarning = (key: string): string =>
{
  // events name an objective by its key, so one without leaves them nothing to name it by.
  if (key === '')
  {
    return MISSING_KEY_WARNING;
  }

  // a tag holding any other character is never read at all.
  if (OBJECTIVE_KEY_FORMAT.test(key) === false)
  {
    return CHARACTERS_WARNING;
  }

  // a state word reads as the state wherever a tag could take it for an objective.
  if (QUEST_STATE_WORDS.includes(key.toLowerCase()))
  {
    return STATE_WORD_WARNING;
  }

  // a plain number reads as the old numbering rather than as a name.
  return PLAIN_NUMBER.test(key)
    ? PLAIN_NUMBER_WARNING
    : '';
};

/**
 * Reports whether J-OMNI-Quests can name an objective by a key: one with nothing for its field to warn of.
 * @param {string} key The key.
 * @returns {boolean} True when the game can name an objective by it.
 */
const isObjectiveKey = (key: string): boolean =>
{
  return objectiveKeyWarning(key) === '';
};

/**
 * Gathers every key a quest's objectives use.
 * @param {readonly OmniObjective[]} objectives The quest's objectives.
 * @returns {ReadonlySet<string>} Their keys.
 */
const keysOf = (objectives: readonly OmniObjective[]): ReadonlySet<string> =>
{
  return new Set(objectives.map(objective => objective.key));
};

/**
 * Every key a quest's objectives use but the one being edited, so a key typed there that another objective already
 * uses can be flagged.
 * @param {readonly OmniObjective[]} objectives The quest's objectives.
 * @param {number} index The place of the objective being edited.
 * @returns {ReadonlySet<string>} The other objectives' keys.
 */
const otherObjectiveKeys = (objectives: readonly OmniObjective[], index: number): ReadonlySet<string> =>
{
  // leave the edited objective out, or its own key would always read as taken.
  const others = objectives.filter((_, place) => place !== index);
  return keysOf(others);
};

/**
 * A key for a new objective that none of the quest's others uses: the objectives' seed, numbered from 2 when taken.
 * @param {readonly OmniObjective[]} objectives The quest's objectives, before the new one joins them.
 * @returns {string} The key.
 */
const newObjectiveKey = (objectives: readonly OmniObjective[]): string =>
{
  return RowKeys.unique(CLEAN_KEY_LISTS.objectives.seed, keysOf(objectives));
};

/**
 * A key for a copy of an objective that none of the quest's others uses: the original's key marked as a copy, numbered
 * from 2 when taken.
 * @param {OmniObjective} original The objective being copied.
 * @param {readonly OmniObjective[]} objectives The quest's objectives, before the copy joins them.
 * @returns {string} The key.
 */
const clonedObjectiveKey = (original: OmniObjective, objectives: readonly OmniObjective[]): string =>
{
  return RowKeys.unique(RowKeys.cloneSeed(original.key), keysOf(objectives));
};

export { clonedObjectiveKey, isObjectiveKey, newObjectiveKey, objectiveKeyWarning, otherObjectiveKeys };
