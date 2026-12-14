import { GamePreview } from '../../core/preview/GamePreview.ts';
import type { QuestLog, TrackedObjective, TrackedQuest } from './questLog.ts';
import { questAt } from './questPreview.ts';
import type { QuestTag } from './questTags.ts';

/**
 * Reports whether a tag waits on one of its quest's objectives rather than on the quest itself, as
 * Game_Event.questConditionalMet decides it: by whether the tag names an objective's key.
 * @param {QuestTag} tag The tag.
 * @returns {boolean} True when it waits on an objective.
 */
const waitsOnObjective = (tag: QuestTag): boolean =>
{
  return tag.objectiveKey !== '';
};

/**
 * Finds the quest a tag names in a log, as QuestManager.quest looks it up: by its key, exactly as written.
 * @param {QuestTag} tag The tag.
 * @param {QuestLog} log The quests the game tracks.
 * @returns {TrackedQuest | null} The quest, or null when the game tracks none by that key, where the game stops with an
 * error the moment it asks.
 */
const questOf = (tag: QuestTag, log: QuestLog): TrackedQuest | null =>
{
  return log.get(tag.key) ?? null;
};

/**
 * Finds the objective a tag names on its quest, as TrackedOmniQuest#objectiveByKey finds it: the one by that key.
 * @param {QuestTag} tag The tag, waiting on an objective.
 * @param {TrackedQuest} quest Its quest.
 * @returns {TrackedObjective | null} The objective, or null when the quest has none by that key, where the game stops
 * with an error the moment it asks.
 */
const objectiveOf = (tag: QuestTag, quest: TrackedQuest): TrackedObjective | null =>
{
  return quest.objectives.find(objective => objective.key === tag.objectiveKey) ?? null;
};

/**
 * Judges one tag against the quests the game tracks, as Game_Event.questConditionalMet does, each quest as the preview
 * shows it: an objective it names holds while that objective is in the state the tag waits for; otherwise the quest
 * itself must be in that state. A quest the game does not track, or an objective its quest lacks, stops the game with
 * an error when it asks, and the editor shows such a page as one that never holds, whatever the preview sets, rather
 * than stopping.
 * @param {QuestTag} tag The tag.
 * @param {QuestLog} log The quests the game tracks, each in its state.
 * @param {GamePreview} preview What the author set to see further along the story; a fresh save's, which sets nothing,
 * by default.
 * @returns {boolean} True when it holds.
 */
const questTagHolds = (tag: QuestTag, log: QuestLog, preview: GamePreview = GamePreview.FRESH): boolean =>
{
  const tracked = questOf(tag, log);
  if (tracked === null)
  {
    return false;
  }

  // the quest as the preview shows it: in whatever it sets of the quest, and as the log has it everywhere else.
  const quest = questAt(tracked, preview);
  if (waitsOnObjective(tag) === false)
  {
    return quest.state === tag.state;
  }

  const objective = objectiveOf(tag, quest);
  return objective !== null && objective.state === tag.state;
};

/**
 * Judges a page's quest tags, as J-OMNI-Quests' alias of Game_Event#meetsConditions does: every tag must hold.
 * @param {readonly QuestTag[]} tags The page's tags.
 * @param {QuestLog} log The quests the game tracks, each in its state.
 * @param {GamePreview} preview What the author set to see further along the story; a fresh save's by default.
 * @returns {boolean} True when they all hold.
 */
const questTagsHold = (tags: readonly QuestTag[], log: QuestLog, preview: GamePreview = GamePreview.FRESH): boolean =>
{
  return tags.every(tag => questTagHolds(tag, log, preview));
};

export { objectiveOf, questOf, questTagHolds, questTagsHold, waitsOnObjective };
