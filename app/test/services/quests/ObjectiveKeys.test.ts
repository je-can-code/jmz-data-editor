import { describe, expect, it } from 'vitest';
import {
  clonedObjectiveKey,
  isObjectiveKey,
  newObjectiveKey,
  objectiveKeyWarning,
  otherObjectiveKeys,
} from '@services/quests/ObjectiveKeys.ts';
import OmniObjective = Questopedia.OmniObjective;

/*
 * The rules an objective's key lives by, which the quest board flags under each key and the map editor's preview
 * keeps its remembered settings by.
 *
 * Events reach an objective by its key alone: the command that completes it, the tags that gate pages and choices on
 * it, and the script calls that ask after it. So a key the game cannot name an objective by is a step nothing can ever
 * move. Each rule below is one way that happens: no key at all, a character the tags cannot read, or a word the tags
 * would read as something else, a quest state or a plain number, the second being how objectives were named before
 * they had keys. Every check is exact, so a key that only begins with a reserved word is a key like any other.
 *
 * And a new or copied objective is minted a key no other objective in its quest uses, so adding one never quietly
 * gives two steps the same name.
 */

/**
 * Builds an objective carrying nothing but a key, the one field these rules read.
 * @param {string} key The objective's key.
 * @returns {OmniObjective} The objective.
 */
const keyed = (key: string): OmniObjective =>
{
  return { key } as OmniObjective;
};

describe('objectiveKeyWarning', () =>
{
  it('asks for a key where there is none', () =>
  {
    // Arrange- an objective nobody has named yet.
    const key = '';

    // Act
    const warning = objectiveKeyWarning(key);

    // Assert
    expect(warning)
      .toBe('Every objective needs a key.');
  });

  it('flags a key holding a character the tags cannot read, beside one that holds none', () =>
  {
    // Arrange- a space where a dash belongs, and the dashed key it was meant to be.
    const keys = [ 'ask millie', 'ask-millie' ];

    // Act
    const warnings = keys.map(objectiveKeyWarning);

    // Assert
    expect(warnings)
      .toStrictEqual([ 'Keys use only letters, numbers, dots, dashes and underscores.', '' ]);
  });

  it('flags every quest state in any case, but never a key that only begins with one', () =>
  {
    // Arrange- three states as an author might type them, and two keys that merely start like one.
    const keys = [ 'completed', 'Active', 'MISSED', 'completed-it', 'inactive2' ];

    // Act
    const warnings = keys.map(objectiveKeyWarning);

    // Assert
    const stateWord = 'Quest states such as "completed" can\'t be used as keys.';
    expect(warnings)
      .toStrictEqual([ stateWord, stateWord, stateWord, '', '' ]);
  });

  it('flags a plain number, signed or not, but never a number with more to it', () =>
  {
    // Arrange- the old numbering's two shapes, and three keys a number only starts.
    const keys = [ '3', '-1', '1.5', '2nd', '1-2' ];

    // Act
    const warnings = keys.map(objectiveKeyWarning);

    // Assert
    const plainNumber = 'Plain numbers can\'t be used as keys.';
    expect(warnings)
      .toStrictEqual([ plainNumber, plainNumber, '', '', '' ]);
  });
});

describe('isObjectiveKey', () =>
{
  it('accepts a key with nothing to warn of and refuses each kind that has something', () =>
  {
    // Arrange- one good key, then one of each problem.
    const keys = [ 'ask-millie', '', 'ask millie', 'Failed', '-1' ];

    // Act
    const accepted = keys.map(isObjectiveKey);

    // Assert
    expect(accepted)
      .toStrictEqual([ true, false, false, false, false ]);
  });
});

describe('otherObjectiveKeys', () =>
{
  it('gathers every other objective\'s key, leaving out only the one being edited', () =>
  {
    // Arrange- the edited objective sits between two whose keys share its start.
    const objectives = [ keyed('scout'), keyed('scout-again'), keyed('scout-again-2') ];

    // Act
    const others = otherObjectiveKeys(objectives, 1);

    // Assert
    expect([ ...others ])
      .toStrictEqual([ 'scout', 'scout-again-2' ]);
  });
});

describe('newObjectiveKey', () =>
{
  it('mints the plain seed for a quest that does not use it yet', () =>
  {
    // Arrange- a quest whose only objective is keyed like the seed, but is not it.
    const objectives = [ keyed('new-objective2') ];

    // Act
    const key = newObjectiveKey(objectives);

    // Assert
    expect(key)
      .toBe('new-objective');
  });

  it('numbers the seed past every key the quest already uses', () =>
  {
    // Arrange- the seed and its first numbered form both taken.
    const objectives = [ keyed('new-objective'), keyed('new-objective2') ];

    // Act
    const key = newObjectiveKey(objectives);

    // Assert
    expect(key)
      .toBe('new-objective3');
  });
});

describe('clonedObjectiveKey', () =>
{
  it('marks the original\'s key as a copy, numbered past a copy that already exists', () =>
  {
    // Arrange- an objective that was copied once already.
    const original = keyed('ask-millie');
    const objectives = [ original, keyed('ask-millie_copy') ];

    // Act
    const key = clonedObjectiveKey(original, objectives);

    // Assert
    expect(key)
      .toBe('ask-millie_copy2');
  });
});
