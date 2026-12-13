import { describe, expect, it } from 'vitest';
import type { JsonValue } from '../../../../src/mapEditor/core/model/json.ts';
import { newGameQuestLog, questConfigNotice, type ServedQuest } from '../../../../src/mapEditor/modules/quest/questLog.ts';

/*
 * A new game tracks every quest data/config.quest.json lists, exactly as J-OMNI-Quests works it out: the quests whose
 * name marks them as the editor's dividers (starting __, == or --) are left out, every other quest is tracked by its key,
 * a later quest taking the key of an earlier one, and every quest and every objective starts inactive, the objectives
 * ordered by id, each keeping the description the config gives it for the editor to show. Nothing moves a quest before
 * a new game's first event runs, so this is what a fresh save holds. A config whose quests or a quest's objectives the
 * file leaves out tracks none of them, and a project without the file tracks no quest at all.
 *
 * That last never passes quietly: a config that could not be read comes with a notice naming the file, saying pages
 * waiting on a quest never show until it is fixed, why in the server's words or that it was not read, and that the
 * notice clears as soon as the file is fixed, since the file is read again whenever it changes; a config that was read
 * comes with none.
 */

/**
 * A quest as the server serves it, every field its model declares, each objective described by its own key.
 * @param {string} key Its key.
 * @param {string} name Its name.
 * @param {string[]} objectiveKeys Its objectives' keys, in the order the file lists them.
 * @returns {ServedQuest} The quest.
 */
const served = (key: string, name: string, objectiveKeys: string[]): ServedQuest =>
{
  const objectives = objectiveKeys.map(objectiveKey => ({
    key: objectiveKey,
    type: 'Indiscriminate',
    description: `Step ${objectiveKey}.`,
    logs: { inactive: '', active: '', completed: '', failed: '', missed: '' },
    fulfillment: { indiscriminate: { hint: '' }, destination: { mapId: 0, x1: 0, x2: 0, y1: 0, y2: 0 }, fetch: { type: 0, id: 0, amount: 0 }, slay: { id: 0, amount: 0 }, quest: { keys: [] } },
    hiddenByDefault: true,
    isOptional: false,
  }));
  return { name, key, objectives, categoryKey: 'side', tagKeys: [], unknownHint: '', overview: '', recommendedLevel: 1, iconIndex: 0 } as ServedQuest;
};

/**
 * A config as the server serves it.
 * @param {ServedQuest[] | null} quests Its quests, or null as for a file leaving them out.
 * @returns {JsonValue} The config.
 */
const config = (quests: ServedQuest[] | null): JsonValue =>
{
  return { quests, tags: [], categories: [] } as unknown as JsonValue;
};

describe('questLog', () =>
{
  describe('newGameQuestLog', () =>
  {
    it('tracks every quest by its key, each inactive, with every objective inactive by its key, in the file\'s order', () =>
    {
      // Arrange: two quests whose keys differ by a letter, one listing keys no sort would leave in place.
      const quests = config([ served('herbalist_delivery', 'Herbalist Delivery', [ 'pick', 'carry', 'hand-over' ]), served('herbalist_deliver', 'Herbalist Errand', [ 'start' ]) ]);

      // Act.
      const log = newGameQuestLog(quests);

      // Assert.
      expect([ ...log ])
        .toStrictEqual([
          [ 'herbalist_delivery', {
            key: 'herbalist_delivery',
            name: 'Herbalist Delivery',
            state: 'inactive',
            objectives: [
              { key: 'pick', state: 'inactive', description: 'Step pick.' },
              { key: 'carry', state: 'inactive', description: 'Step carry.' },
              { key: 'hand-over', state: 'inactive', description: 'Step hand-over.' },
            ],
          } ],
          [ 'herbalist_deliver', { key: 'herbalist_deliver', name: 'Herbalist Errand', state: 'inactive', objectives: [ { key: 'start', state: 'inactive', description: 'Step start.' } ] } ],
        ]);
    });

    it('leaves out the dividers, named from __, == or --, and keeps a name holding those marks later on', () =>
    {
      // Arrange: Chef Adventure's own divider, the two other marks, and a quest whose name only holds one partway.
      const quests = config([
        served('divider-main', '=== MAIN QUESTS', [ 'start' ]),
        served('divider-old', '__ RETIRED', [ 'start' ]),
        served('divider-wip', '-- UNFINISHED', [ 'start' ]),
        served('tribute-002', 'Tribute -- Part II', [ 'start' ]),
      ]);

      // Act.
      const keys = [ ...newGameQuestLog(quests).keys() ];

      // Assert.
      expect(keys)
        .toStrictEqual([ 'tribute-002' ]);
    });

    it('tracks the later of two quests sharing a key, its objectives with it', () =>
    {
      // Arrange: the same key twice, the later quest with other objectives.
      const quests = config([ served('cerak-001', 'Old Cerak', [ 'ask', 'leave' ]), served('cerak-001', 'Cerak\'s Request', [ 'ask', 'travel', 'fight', 'report' ]) ]);

      // Act.
      const log = newGameQuestLog(quests);

      // Assert.
      expect([ log.size, log.get('cerak-001')?.name, log.get('cerak-001')?.objectives.map(objective => objective.key) ])
        .toStrictEqual([ 1, 'Cerak\'s Request', [ 'ask', 'travel', 'fight', 'report' ] ]);
    });

    it('tracks no quest for a config leaving its quests out, and no objective for a quest leaving its objectives out', () =>
    {
      // Arrange.
      const bare = { ...served('mittens-001', 'Mittens', []), objectives: null } as ServedQuest;

      // Act.
      const logs = [ newGameQuestLog(config(null)), newGameQuestLog(config([ bare ])) ];

      // Assert.
      expect(logs.map(log => [ ...log ]))
        .toStrictEqual([ [], [ [ 'mittens-001', { key: 'mittens-001', name: 'Mittens', state: 'inactive', objectives: [] } ] ] ]);
    });

    it('tracks no quest for a project without the file', () =>
    {
      // Arrange: nothing was read.

      // Act.
      const log = newGameQuestLog(null);

      // Assert.
      expect(log.size)
        .toBe(0);
    });
  });

  describe('questConfigNotice', () =>
  {
    it('says pages waiting on a quest never show until the file is fixed, and why, in the server\'s words', () =>
    {
      // Arrange: the server could not decode the file.
      const problem = 'data/config.quest.json: json: unknown field "quest"';

      // Act.
      const notice = questConfigNotice(null, problem);

      // Assert.
      expect(notice)
        .toStrictEqual({
          id: 'quest.config',
          title: 'Pages waiting on a quest never show until data/config.quest.json is fixed.',
          detail: 'It could not be read: data/config.quest.json: json: unknown field "quest". This clears as soon as the file is fixed.',
        });
    });

    it('says the file was not read when nothing said why', () =>
    {
      // Arrange: no config, and no reason.

      // Act.
      const notice = questConfigNotice(null, undefined);

      // Assert.
      expect(notice?.detail)
        .toBe('It was not read. This clears as soon as the file is fixed.');
    });

    it('says nothing of a config that was read', () =>
    {
      // Arrange.
      const quests = config([ served('herbalist_delivery', 'Herbalist Delivery', [ 'pick' ]) ]);

      // Act.
      const notice = questConfigNotice(quests, undefined);

      // Assert.
      expect(notice)
        .toBeNull();
    });
  });
});
