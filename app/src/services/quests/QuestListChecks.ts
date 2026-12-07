import type { DeleteCheck } from '@services/rows/RowStructure.ts';
import OmniCategory = Questopedia.OmniCategory;
import OmniQuest = Questopedia.OmniQuest;
import OmniTag = Questopedia.OmniTag;

/**
 * Why the last quest category can never be deleted: every quest names one, so a log with none has nowhere to file a
 * quest.
 */
const LAST_CATEGORY_REFUSAL = 'Cannot delete last category; consider modifying it instead.';

/**
 * Counts quests in a sentence.
 * @param {number} count How many quests.
 * @returns {string} The count, with "quest" or "quests" after it.
 */
const questCountLabel = (count: number): string =>
{
  return `${count} ${count === 1 ? 'quest' : 'quests'}`;
};

/**
 * The quest categories' own check on a Delete: the last category can't go, and deleting categories quests are filed
 * under goes ahead with a warning saying how many quests lose theirs.
 * @param {OmniCategory[]} categories The categories as they stand.
 * @param {number[]} indices The categories being deleted.
 * @param {readonly OmniQuest[]} quests Every quest.
 * @returns {DeleteCheck} The refusal, the warning, or neither.
 */
const categoryDeleteCheck = (categories: OmniCategory[], indices: number[], quests: readonly OmniQuest[]): DeleteCheck =>
{
  // a log always keeps at least one category to file quests under.
  if (indices.length >= categories.length)
  {
    return { refuse: LAST_CATEGORY_REFUSAL };
  }

  // say how many quests are filed under a category that is going.
  const going = new Set(indices.map(index => categories[ index ].key));
  const affected = quests.filter(quest => going.has(quest.categoryKey)).length;
  if (affected === 0)
  {
    return {};
  }

  const what = going.size === 1
    ? 'this category'
    : 'these categories';
  return { warn: `${questCountLabel(affected)} had ${what} applied.` };
};

/**
 * The quest tags' own check on a Delete: deleting tags quests carry goes ahead with a warning saying how many quests
 * lose one.
 * @param {OmniTag[]} tags The tags as they stand.
 * @param {number[]} indices The tags being deleted.
 * @param {readonly OmniQuest[]} quests Every quest.
 * @returns {DeleteCheck} The warning, or nothing.
 */
const tagDeleteCheck = (tags: OmniTag[], indices: number[], quests: readonly OmniQuest[]): DeleteCheck =>
{
  // say how many quests carry a tag that is going.
  const going = new Set(indices.map(index => tags[ index ].key));
  const affected = quests.filter(quest => quest.tagKeys.some(tagKey => going.has(tagKey))).length;
  if (affected === 0)
  {
    return {};
  }

  const what = going.size === 1
    ? 'this tag'
    : 'these tags';
  return { warn: `${questCountLabel(affected)} had ${what} applied.` };
};

export { categoryDeleteCheck, tagDeleteCheck };
