import { describe, expect, it } from 'vitest';
import { GamePreview } from '../../../../src/mapEditor/core/preview/GamePreview.ts';
import {
  objectiveOf,
  questOf,
  questTagHolds,
  questTagsHold,
  waitsOnObjective,
} from '../../../../src/mapEditor/modules/quest/questConditions.ts';
import type { QuestLog, TrackedQuest } from '../../../../src/mapEditor/modules/quest/questLog.ts';
import type { QuestState, QuestTag } from '../../../../src/mapEditor/modules/quest/questTags.ts';

/*
 * A quest tag is judged exactly as J-OMNI-Quests judges it against the quests the game tracks: a tag naming an objective
 * holds while that objective is in the state it waits for, and never for an objective the quest lacks, even one another
 * quest has, or one only a key's start matches; a tag naming none holds while the quest itself is in that state.
 * Quests and objectives are both found by their key exactly, so a key differing by a letter, a suffix or its case names
 * something else, and a quest the game does not track (the plugin stops the game with an error when it asks after one)
 * holds nothing. A tag still naming an objective by the old numbering names an objective no quest has, so it never
 * holds. A page's tags hold only while every one of them does.
 *
 * Every tag is judged at the window's preview: a quest the preview sets is judged as it sets it, its objectives in the
 * states set and the quest in a state of its own or where its objectives put it, and a quest it leaves alone as the log
 * has it. What is set of one quest never reaches another, however alike their keys, and a quest the game does not track
 * holds nothing whatever the preview sets of it.
 */

/**
 * The quests a game in progress tracks: a delivery under way, its objectives in each of the five states; and a sequel
 * whose key differs only by a suffix, completed, sharing the delivery's first objective's key and holding a rest the
 * delivery lacks.
 */
const LOG: QuestLog = new Map<string, TrackedQuest>([
  [ 'herbalist_delivery', {
    key: 'herbalist_delivery',
    name: 'Herbalist Delivery',
    state: 'active',
    objectives: [
      { key: 'pick-herbs', state: 'completed', description: 'Pick the herbs.' },
      { key: 'carry', state: 'active', description: 'Carry them to town.' },
      { key: 'hand-over', state: 'inactive', description: 'Hand them over.' },
      { key: 'keep-fresh', state: 'failed', description: 'Keep them fresh.' },
      { key: 'find-rare', state: 'missed', description: 'Find the rare one.' },
    ],
  } ],
  [ 'herbalist_delivery_2', {
    key: 'herbalist_delivery_2',
    name: 'Herbalist Delivery II',
    state: 'completed',
    objectives: [
      { key: 'pick-herbs', state: 'completed', description: 'Pick more herbs.' },
      { key: 'rest', state: 'active', description: 'Rest.' },
    ],
  } ],
]);

/**
 * Builds a tag as the reader reads one.
 * @param {string} key The quest's key, as written.
 * @param {string} objectiveKey The objective's key, or an empty string for the quest itself.
 * @param {QuestState} state The state waited for.
 * @returns {QuestTag} The tag.
 */
const tag = (key: string, objectiveKey: string = '', state: QuestState = 'active'): QuestTag =>
{
  return { key, objectiveKey, state };
};

/**
 * Every state, in the plugin's order.
 */
const STATES: readonly QuestState[] = [ 'inactive', 'active', 'completed', 'failed', 'missed' ];

/**
 * The delivery's objectives, in the order the log lists them: completed, active, inactive, failed and missed.
 */
const DELIVERY_STEPS: readonly string[] = [ 'pick-herbs', 'carry', 'hand-over', 'keep-fresh', 'find-rare' ];

/**
 * The same two quests as a new game tracks them: every quest and objective inactive.
 */
const NEW_GAME: QuestLog = new Map([ ...LOG ].map(([ key, quest ]) => [
  key,
  { ...quest, state: 'inactive' as const, objectives: quest.objectives.map(objective => ({ ...objective, state: 'inactive' as const })) },
]));

describe('questConditions', () =>
{
  describe('waitsOnObjective', () =>
  {
    it('waits on an objective whenever the tag names one, and on the quest itself when it names none', () =>
    {
      // Arrange.
      const tags = [ tag('herbalist_delivery', 'pick-herbs'), tag('herbalist_delivery', 'keep-fresh', 'failed'), tag('herbalist_delivery'), tag('herbalist_delivery', '', 'inactive') ];

      // Act.
      const waits = tags.map(waitsOnObjective);

      // Assert.
      expect(waits)
        .toStrictEqual([ true, true, false, false ]);
    });
  });

  describe('questOf', () =>
  {
    it('finds the quest by its key exactly, passing over a key that differs by a suffix', () =>
    {
      // Arrange.
      const tags = [ tag('herbalist_delivery'), tag('herbalist_delivery_2') ];

      // Act.
      const names = tags.map(each => questOf(each, LOG)?.name);

      // Assert.
      expect(names)
        .toStrictEqual([ 'Herbalist Delivery', 'Herbalist Delivery II' ]);
    });

    it('finds nothing for a key the game tracks no quest by, however close', () =>
    {
      // Arrange: a key shorter by its last word, one longer by a suffix, and the right key in capitals.
      const tags = [ tag('herbalist'), tag('herbalist_delivery_3'), tag('HERBALIST_DELIVERY') ];

      // Act.
      const quests = tags.map(each => questOf(each, LOG));

      // Assert.
      expect(quests)
        .toStrictEqual([ null, null, null ]);
    });
  });

  describe('objectiveOf', () =>
  {
    it('finds the objective by its key on the tag\'s own quest, and nothing for one only another quest has or only a key\'s start matches', () =>
    {
      // Arrange.
      const delivery = LOG.get('herbalist_delivery') as TrackedQuest;
      const tags = [ tag('herbalist_delivery', 'hand-over'), tag('herbalist_delivery', 'rest'), tag('herbalist_delivery', 'hand') ];

      // Act.
      const found = tags.map(each => objectiveOf(each, delivery));

      // Assert.
      expect(found)
        .toStrictEqual([ { key: 'hand-over', state: 'inactive', description: 'Hand them over.' }, null, null ]);
    });
  });

  describe('questTagHolds', () =>
  {
    it('holds a tag naming only a quest while that quest is active, and not for its completed sequel', () =>
    {
      // Arrange.
      const tags = [ tag('herbalist_delivery'), tag('herbalist_delivery_2') ];

      // Act.
      const held = tags.map(each => questTagHolds(each, LOG));

      // Assert.
      expect(held)
        .toStrictEqual([ true, false ]);
    });

    it('holds an objective\'s tag only while the objective is in the state waited for, for each of the five states', () =>
    {
      // Arrange: each objective of the delivery, completed, active, inactive, failed and missed, asked about each state
      // in turn.
      const asked = DELIVERY_STEPS.map(objectiveKey => STATES.map(state => tag('herbalist_delivery', objectiveKey, state)));

      // Act.
      const held = asked.map(row => row.map(each => questTagHolds(each, LOG)));

      // Assert: inactive, active, completed, failed, missed across; the delivery's objectives in order down.
      expect(held)
        .toStrictEqual([
          [ false, false, true, false, false ],
          [ false, true, false, false, false ],
          [ true, false, false, false, false ],
          [ false, false, false, true, false ],
          [ false, false, false, false, true ],
        ]);
    });

    it('never holds an objective the quest lacks, in any state, nor one named by the old numbering', () =>
    {
      // Arrange: the rest, which only the sequel has, asked of the delivery in every state; and an objective named the
      // old way, waiting for the state the delivery itself is in, so only reading it as an objective keeps it false.
      const tags = [ ...STATES.map(state => tag('herbalist_delivery', 'rest', state)), tag('herbalist_delivery', '-1', 'active') ];

      // Act.
      const held = tags.map(each => questTagHolds(each, LOG));

      // Assert.
      expect(held)
        .toStrictEqual([ false, false, false, false, false, false ]);
    });

    it('judges the quest itself for a tag naming no objective', () =>
    {
      // Arrange: the sequel completed and the delivery under way, each asked whether it is completed.
      const tags = [ tag('herbalist_delivery_2', '', 'completed'), tag('herbalist_delivery', '', 'completed'), tag('herbalist_delivery', '', 'active') ];

      // Act.
      const held = tags.map(each => questTagHolds(each, LOG));

      // Assert.
      expect(held)
        .toStrictEqual([ true, false, true ]);
    });

    it('never holds for a quest the game does not track, whatever it waits for', () =>
    {
      // Arrange: an untracked quest, alone and with an objective in a state.
      const tags = [ tag('herbalist'), tag('herbalist_delivery_3', 'hand-over', 'inactive') ];

      // Act.
      const held = tags.map(each => questTagHolds(each, LOG));

      // Assert.
      expect(held)
        .toStrictEqual([ false, false ]);
    });

    it('holds an objective\'s tag at the state the preview sets it, every other objective as a new game has it', () =>
    {
      // Arrange: the delivery's carrying under way.
      const preview = GamePreview.FRESH.with('quest.states', 'herbalist_delivery', { objectives: { carry: 'active' } });
      const tags = [ tag('herbalist_delivery', 'carry'), tag('herbalist_delivery', 'carry', 'inactive'), tag('herbalist_delivery', 'hand-over', 'inactive'), tag('herbalist_delivery', 'pick-herbs') ];

      // Act.
      const held = tags.map(each => [ questTagHolds(each, NEW_GAME, preview), questTagHolds(each, NEW_GAME) ]);

      // Assert: at the preview, then on a fresh save.
      expect(held)
        .toStrictEqual([ [ true, false ], [ false, true ], [ true, true ], [ false, false ] ]);
    });

    it('holds a tag on the quest itself where its objectives put it, and at a state of its own once the preview gives one', () =>
    {
      // Arrange: the carrying under way; then the same with the quest completed of its own.
      const underWay = GamePreview.FRESH.with('quest.states', 'herbalist_delivery', { objectives: { carry: 'active' } });
      const completed = GamePreview.FRESH.with('quest.states', 'herbalist_delivery', { state: 'completed', objectives: { carry: 'active' } });
      const tags = [ tag('herbalist_delivery'), tag('herbalist_delivery', '', 'inactive'), tag('herbalist_delivery', '', 'completed') ];

      // Act.
      const held = [ underWay, completed ].map(preview => tags.map(each => questTagHolds(each, NEW_GAME, preview)));

      // Assert: active, inactive, completed across; under way, then completed of its own, down.
      expect(held)
        .toStrictEqual([ [ true, false, false ], [ false, false, true ] ]);
    });

    it('wakes nothing on a quest whose key differs by a suffix, nor on a quest the game does not track', () =>
    {
      // Arrange: the sequel's picking under way, a key the delivery has too; and an untracked quest set active.
      const preview = GamePreview.FRESH.with('quest.states', 'herbalist_delivery_2', { objectives: { 'pick-herbs': 'active' } })
        .with('quest.states', 'herbalist', { state: 'active' });
      const tags = [ tag('herbalist_delivery', 'pick-herbs'), tag('herbalist_delivery'), tag('herbalist_delivery_2', 'pick-herbs'), tag('herbalist') ];

      // Act.
      const held = tags.map(each => questTagHolds(each, NEW_GAME, preview));

      // Assert.
      expect(held)
        .toStrictEqual([ false, false, true, false ]);
    });
  });

  describe('questTagsHold', () =>
  {
    it('holds a page while every one of its tags holds, and not once any one fails', () =>
    {
      // Arrange: a sequel completed and its quest under way, which hold; then the same with a third that does not.
      const pages = [
        [ tag('herbalist_delivery_2', '', 'completed'), tag('herbalist_delivery', 'carry') ],
        [ tag('herbalist_delivery_2', '', 'completed'), tag('herbalist_delivery', 'carry'), tag('herbalist_delivery', 'hand-over', 'completed') ],
      ];

      // Act.
      const held = pages.map(tags => questTagsHold(tags, LOG));

      // Assert.
      expect(held)
        .toStrictEqual([ true, false ]);
    });

    it('holds a page at the preview while every one of its tags holds there, each quest as the preview sets it', () =>
    {
      // Arrange: a sequel's offer, waiting for the sequel to be inactive and the delivery completed, as quest-givers do.
      const offer = [ tag('herbalist_delivery_2', '', 'inactive'), tag('herbalist_delivery', '', 'completed') ];
      const done = GamePreview.FRESH.with('quest.states', 'herbalist_delivery', { state: 'completed' });

      // Act.
      const held = [ questTagsHold(offer, NEW_GAME), questTagsHold(offer, NEW_GAME, done), questTagsHold(offer, NEW_GAME, done.with('quest.states', 'herbalist_delivery_2', { state: 'active' })) ];

      // Assert: not on a fresh save; once the delivery is done; not once the sequel is under way too.
      expect(held)
        .toStrictEqual([ false, true, false ]);
    });
  });
});
