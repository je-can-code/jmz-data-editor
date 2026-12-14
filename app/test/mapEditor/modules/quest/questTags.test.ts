import { describe, expect, it } from 'vitest';
import { readQuestTag, readQuestTags } from '../../../../src/mapEditor/modules/quest/questTags.ts';
import { command, page, text } from '../../support/eventKindFixtures.ts';

/*
 * J-OMNI-Quests' page tags, read exactly as the plugin reads them: from a page's comment lines, its first line (108) and
 * any later one (408) alike, each offered only when it is one tag filling the whole line, in the order written. Four
 * shapes, tried in the plugin's order: [QUEST_KEY, OBJECTIVE_KEY, STATE] waits for that objective to be in the state
 * named (inactive, active, completed, failed or missed, in any case); [QUEST_KEY, STATE] for the quest itself to be in
 * it; [QUEST_KEY, OBJECTIVE_KEY] for that objective to be active; and [QUEST_KEY] for the quest to be active. Case never
 * matters, and one space may follow the colon and each comma.
 *
 * The order is what gives a two-part tag its meaning: a state word there waits on the quest, while a key that only
 * begins like one is an objective. And every key is taken exactly as written, the way the plugin takes what its
 * patterns capture, so a key that looks like a number or a yes or no is still a key, and the numbers older tags named
 * objectives by now name objectives keyed by those numbers, which no quest has.
 *
 * A state the plugin does not know, a fourth part, an empty list, a key holding a space, two spaces after a comma, and
 * the choice family, which gates a Show Choices branch, are no page tags at all; nor is a line holding words besides
 * its tag, a tag in a message, or a comment holding no text.
 */
describe('questTags', () =>
{
  describe('readQuestTag', () =>
  {
    it('reads a quest alone as waiting for that quest to be active', () =>
    {
      // Arrange.
      const line = '<pageQuestCondition:[herbalist_delivery]>';

      // Act.
      const tag = readQuestTag(line);

      // Assert.
      expect(tag)
        .toStrictEqual({ key: 'herbalist_delivery', objectiveKey: '', state: 'active' });
    });

    it('reads a quest and an objective as waiting for that objective to be active, with a space after the comma or none', () =>
    {
      // Arrange: the second objective's key only begins like a state, so it is no state.
      const lines = [ '<pageQuestCondition:[herbalist_delivery, ask-millie]>', '<pageQuestCondition:[herbalist_delivery,completed-it]>' ];

      // Act.
      const tags = lines.map(readQuestTag);

      // Assert.
      expect(tags)
        .toStrictEqual([
          { key: 'herbalist_delivery', objectiveKey: 'ask-millie', state: 'active' },
          { key: 'herbalist_delivery', objectiveKey: 'completed-it', state: 'active' },
        ]);
    });

    it('reads a quest and each of the five states, in any case, as waiting for the quest itself to be in it', () =>
    {
      // Arrange: a state word where an objective's key could stand, which the plugin tries as a state first.
      const lines = [
        '<pageQuestCondition:[main-004, inactive]>',
        '<pageQuestCondition:[main-004, Active]>',
        '<pageQuestCondition:[main-004, COMPLETED]>',
        '<pageQuestCondition:[main-004,failed]>',
        '<PAGEQUESTCONDITION: [main-004, missed]>',
      ];

      // Act.
      const tags = lines.map(readQuestTag);

      // Assert.
      expect(tags)
        .toStrictEqual([
          { key: 'main-004', objectiveKey: '', state: 'inactive' },
          { key: 'main-004', objectiveKey: '', state: 'active' },
          { key: 'main-004', objectiveKey: '', state: 'completed' },
          { key: 'main-004', objectiveKey: '', state: 'failed' },
          { key: 'main-004', objectiveKey: '', state: 'missed' },
        ]);
    });

    it('reads a quest, an objective and each of the five states, in any case, as waiting for that objective to be in it', () =>
    {
      // Arrange.
      const lines = [
        '<pageQuestCondition:[richpoor-001, meet-the-rich, inactive]>',
        '<pageQuestCondition:[richpoor-001, meet-the-rich, Active]>',
        '<pageQuestCondition:[richpoor-001, meet-the-poor, COMPLETED]>',
        '<pageQuestCondition:[richpoor-001,choose,failed]>',
        '<PAGEQUESTCONDITION: [richpoor-001, choose, missed]>',
      ];

      // Act.
      const tags = lines.map(readQuestTag);

      // Assert.
      expect(tags)
        .toStrictEqual([
          { key: 'richpoor-001', objectiveKey: 'meet-the-rich', state: 'inactive' },
          { key: 'richpoor-001', objectiveKey: 'meet-the-rich', state: 'active' },
          { key: 'richpoor-001', objectiveKey: 'meet-the-poor', state: 'completed' },
          { key: 'richpoor-001', objectiveKey: 'choose', state: 'failed' },
          { key: 'richpoor-001', objectiveKey: 'choose', state: 'missed' },
        ]);
    });

    it('takes every key exactly as written, numbers, yes and no, and the old numbering\'s objectives alike', () =>
    {
      // Arrange: a key starting with digits, a decimal, a word for infinity, true in capitals, and the two shapes older
      // tags named objectives by, a number and a negative one.
      const lines = [
        '<pageQuestCondition:[2nd-errand]>',
        '<pageQuestCondition:[1.5, 2]>',
        '<pageQuestCondition:[Infinity, 0, inactive]>',
        '<pageQuestCondition:[TRUE]>',
        '<pageQuestCondition:[cerak-001, -1, inactive]>',
        '<pageQuestCondition:[herbalist_delivery, -1]>',
      ];

      // Act.
      const tags = lines.map(readQuestTag);

      // Assert.
      expect(tags)
        .toStrictEqual([
          { key: '2nd-errand', objectiveKey: '', state: 'active' },
          { key: '1.5', objectiveKey: '2', state: 'active' },
          { key: 'Infinity', objectiveKey: '0', state: 'inactive' },
          { key: 'TRUE', objectiveKey: '', state: 'active' },
          { key: 'cerak-001', objectiveKey: '-1', state: 'inactive' },
          { key: 'herbalist_delivery', objectiveKey: '-1', state: 'active' },
        ]);
    });

    it('reads no tag from a shape the plugin does not declare, two spaces, the choice family, or another plugin\'s tag', () =>
    {
      // Arrange: an unknown state; a fourth part; an empty list; a key holding a space; two spaces after a comma; a
      // choice tag; J-TIME's hours.
      const lines = [
        '<pageQuestCondition:[herbalist_delivery, ask-millie, done]>',
        '<pageQuestCondition:[herbalist_delivery, ask-millie, active, 2]>',
        '<pageQuestCondition:[]>',
        '<pageQuestCondition:[herbalist delivery]>',
        '<pageQuestCondition:[herbalist_delivery,  ask-millie]>',
        '<choiceQuestCondition:[herbalist_delivery]>',
        '<hourRangePage:18-5>',
      ];

      // Act.
      const tags = lines.map(readQuestTag);

      // Assert.
      expect(tags)
        .toStrictEqual([ null, null, null, null, null, null, null ]);
    });
  });

  describe('readQuestTags', () =>
  {
    it('reads the tags of a page\'s comments, first lines and later ones, in the order written, passing over other tags', () =>
    {
      // Arrange: a quest-giver's page waiting for the next quest to be inactive and the last one completed, with its
      // light between them on the comment's second line.
      const shown = page([
        command(108, [ '<pageQuestCondition:[richpoor-002, inactive]>' ]),
        command(408, [ '<light:[2]>' ]),
        command(408, [ '<pageQuestCondition:[richpoor-001, completed]>' ]),
      ]);

      // Act.
      const tags = readQuestTags(shown);

      // Assert.
      expect(tags)
        .toStrictEqual([
          { key: 'richpoor-002', objectiveKey: '', state: 'inactive' },
          { key: 'richpoor-001', objectiveKey: '', state: 'completed' },
        ]);
    });

    it('reads nothing from a line J-Base does not offer, a tag in a message, or a comment holding no text', () =>
    {
      // Arrange: words after the tag; a space before it; spoken in a message; a script line; a comment with no text; a
      // comment holding a number.
      const shown = page([
        command(108, [ '<pageQuestCondition:[herbalist_delivery]> offer' ]),
        command(108, [ ' <pageQuestCondition:[herbalist_delivery]>' ]),
        ...text([ '<pageQuestCondition:[herbalist_delivery]>' ]),
        command(355, [ '<pageQuestCondition:[herbalist_delivery]>' ]),
        command(108, []),
        command(408, [ 7 ]),
      ]);

      // Act.
      const tags = readQuestTags(shown);

      // Assert.
      expect(tags)
        .toStrictEqual([]);
    });
  });
});
