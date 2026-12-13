import type { RmmzEventPage } from '../../core/model/rmmzTypes.ts';

/**
 * The states a quest or one of its objectives can be in, as J-OMNI-Quests' OmniQuest.States and OmniObjective.States
 * name them; both number them alike, so a tag asks the one list of either.
 */
type QuestState = 'inactive' | 'active' | 'completed' | 'failed' | 'missed';

/**
 * One quest condition a page carries, as J-OMNI-Quests' OmniConditional holds it once Game_Event.toQuestConditional has
 * read the tag: the quest, the objective if the tag names one, and the state it waits for.
 */
type QuestTag = {
  /**
   * The key of the quest the tag names, exactly as written, which the plugin looks the quest up by.
   */
  readonly key: string;

  /**
   * The key of the objective the tag waits on, exactly as written, or an empty string when it waits on the quest
   * itself.
   */
  readonly objectiveKey: string;

  /**
   * The state the tag waits for: active, unless the tag names another.
   */
  readonly state: QuestState;
};

/**
 * One shape a page tag can take: its pattern, exactly as J-OMNI-Quests declares it in J.OMNI.EXT.QUEST.RegExp, and how
 * Game_Event.toQuestConditional builds a condition from what it captures.
 */
type PageQuestShape = {
  readonly pattern: RegExp;
  readonly read: (captures: RegExpExecArray) => QuestTag;
};

/**
 * Reads the state a tag names as the plugin's OmniQuest.FromStringToStateId does, in any case.
 * @param {string} written The state as the tag writes it, one of the five in any case, as the patterns admit.
 * @returns {QuestState} The state.
 */
const stateOf = (written: string): QuestState =>
{
  return written.toLowerCase() as QuestState;
};

/**
 * J-OMNI-Quests' page tags, in the order Game_Event.toQuestConditional tries them: an objective in a named state
 * (EventQuestObjectiveForState), the quest in a named state (EventQuestState), an objective being active
 * (EventQuestObjective), and the quest being active (EventQuest). The order decides what a two-part tag means: a quest
 * state is tried before an objective, so {@code [main-004, completed]} waits on the quest, which is why no objective's
 * key may be a state word. Case never matters, one space may follow the colon and each comma, and a key holds only
 * letters, digits, underscores, dots and hyphens.
 *
 * <pre>
 * Structure:
 *  <pageQuestCondition:[QUEST_KEY, OBJECTIVE_KEY, STATE]>
 *  <pageQuestCondition:[QUEST_KEY, STATE]>
 *  <pageQuestCondition:[QUEST_KEY, OBJECTIVE_KEY]>
 *  <pageQuestCondition:[QUEST_KEY]>
 *
 * Example:
 *  <pageQuestCondition:[herbalist_delivery, ask-millie, completed]>
 *
 * Translation:
 *  The page shows only while the objective "ask-millie" of the quest "herbalist_delivery" is completed.
 * </pre>
 */
const PAGE_QUEST_SHAPES: readonly PageQuestShape[] = [
  {
    pattern: /<pageQuestCondition: ?\[([\w.-]+), ?([\w.-]+), ?(inactive|active|completed|failed|missed)]>/i,
    read: ([ , key, objectiveKey, state ]) => ({ key, objectiveKey, state: stateOf(state) }),
  },
  {
    pattern: /<pageQuestCondition: ?\[([\w.-]+), ?(inactive|active|completed|failed|missed)]>/i,
    read: ([ , key, state ]) => ({ key, objectiveKey: '', state: stateOf(state) }),
  },
  {
    pattern: /<pageQuestCondition: ?\[([\w.-]+), ?([\w.-]+)]>/i,
    read: ([ , key, objectiveKey ]) => ({ key, objectiveKey, state: 'active' }),
  },
  {
    pattern: /<pageQuestCondition: ?\[([\w.-]+)]>/i,
    read: ([ , key ]) => ({ key, objectiveKey: '', state: 'active' }),
  },
];

/**
 * What a comment line must be before J-Base offers it to any plugin (J.BASE.RegExp.ParsableComment): one tag filling the
 * whole line, made only of these characters.
 */
const PARSABLE_COMMENT = /^<[[\]\w :"',.!?+\-*/\\#~%=();]+>$/i;

/**
 * The command codes of a comment's first line and of each line after it (Game_Event.matchesControlCode).
 */
const COMMENT_CODES: readonly number[] = [ 108, 408 ];

/**
 * Reads the quest condition one comment line carries, as Game_Event.toQuestConditional reads it: the first of the page
 * tag's shapes the line matches owns it, and the condition is built straight from what that shape captures.
 * @param {string} text The line.
 * @returns {QuestTag | null} The condition, or null when the line carries no page tag.
 */
const readQuestTag = (text: string): QuestTag | null =>
{
  // the shapes are tried in the plugin's order, so the first to match decides what the tag means.
  for (const shape of PAGE_QUEST_SHAPES)
  {
    const captures = shape.pattern.exec(text);
    if (captures !== null)
    {
      return shape.read(captures);
    }
  }

  return null;
};

/**
 * Reads every quest condition a page carries, as J-OMNI-Quests' alias of Game_Event#meetsConditions gathers them: from
 * the page's comment lines, first lines and later ones alike, each of which J-Base offers only when it is one tag filling
 * the whole line, in the order they are written. A line holding words besides its tag, a tag anywhere but a comment, or
 * the choice family's tags, which gate a Show Choices branch rather than a page, gate nothing here.
 * @param {RmmzEventPage} page The page.
 * @returns {QuestTag[]} The conditions, in order; empty for a page no quest holds back.
 */
const readQuestTags = (page: RmmzEventPage): QuestTag[] =>
{
  return page.list.flatMap(command =>
  {
    const [ text ] = command.parameters;
    if (COMMENT_CODES.includes(command.code) === false || typeof text !== 'string' || PARSABLE_COMMENT.test(text) === false)
    {
      return [];
    }

    const tag = readQuestTag(text);
    return tag === null ? [] : [ tag ];
  });
};

export { readQuestTag, readQuestTags };
export type { QuestState, QuestTag };
