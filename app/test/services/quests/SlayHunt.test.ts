import { describe, expect, it } from 'vitest';
import {
  affixStates,
  huntMutants,
  huntOneEnemy,
  huntsNothing,
  isMutantHunt,
  minTierFrom,
  needsLabel,
  slayTargetName,
  stateIdsOf,
} from '@services/quests/SlayHunt.ts';
import SlayData = Questopedia.SlayData;

/**
 * A slay objective either hunts one enemy or hunts mutants, and the game decides which by reading the objective's
 * fields straight off the file. These helpers are how the quest board reads those same fields, so they owe the board
 * the game's own answers. An objective naming an enemy hunts that enemy alone, whatever mutant criteria sit beside
 * it. One naming none hunts mutants as soon as any criterion is set, and hunts nothing at all until then, which the
 * board warns about because the game would let a player take that quest and never finish it. The board also leans on
 * them for what it writes: only prefix and suffix states are offered to a mutant hunt, and picked states are written
 * in id order, so the same picks always produce the same file.
 */
describe('SlayHunt', () =>
{
  /**
   * Builds slay data that names no enemy and sets no criterion, with the given changes on top.
   * @param {Partial<SlayData>} changes The fields to set.
   * @returns {SlayData} The slay data.
   */
  const slay = (changes: Partial<SlayData> = {}): SlayData =>
  {
    return { id: -1, amount: 10, minTier: 0, mutant: false, stateIds: [], label: '', ...changes };
  };

  /**
   * Builds a state that enemies can roll in the given slots.
   * @param {number} id The state's id.
   * @param {boolean} enemyPrefix Whether enemies can roll it as a prefix.
   * @param {boolean} enemySuffix Whether enemies can roll it as a suffix.
   * @returns {{ id: number, passiveAbs: { enemyPrefix: boolean, enemySuffix: boolean } }} The state.
   */
  const state = (id: number, enemyPrefix: boolean, enemySuffix: boolean) =>
  {
    return { id, passiveAbs: { enemyPrefix, enemySuffix } };
  };

  describe('isMutantHunt', () =>
  {
    it('is never a mutant hunt when the objective names an enemy, even beside every mutant criterion', () =>
    {
      // Arrange- every criterion is set, so only the named enemy can be why it is not a mutant hunt.
      const data = slay({ id: 7, mutant: true, minTier: 3, stateIds: [ 376 ] });

      // Act
      const result = isMutantHunt(data);

      // Assert
      expect(result)
        .toBe(false);
    });

    it('is a mutant hunt when it names no enemy and counts any mutant', () =>
    {
      // Arrange
      const data = slay({ mutant: true });

      // Act
      const result = isMutantHunt(data);

      // Assert
      expect(result)
        .toBe(true);
    });

    it('is a mutant hunt when it names no enemy and asks for a stripe tier', () =>
    {
      // Arrange
      const data = slay({ minTier: 1 });

      // Act
      const result = isMutantHunt(data);

      // Assert
      expect(result)
        .toBe(true);
    });

    it('is a mutant hunt when it names no enemy and asks for a state', () =>
    {
      // Arrange
      const data = slay({ stateIds: [ 386 ] });

      // Act
      const result = isMutantHunt(data);

      // Assert
      expect(result)
        .toBe(true);
    });

    it('is not a mutant hunt when it names no enemy and sets no criterion', () =>
    {
      // Arrange- a label alone says nothing about which mutants count.
      const data = slay({ label: 'mutants' });

      // Act
      const result = isMutantHunt(data);

      // Assert
      expect(result)
        .toBe(false);
    });
  });

  describe('huntsNothing', () =>
  {
    it('always has something to hunt when the objective names an enemy', () =>
    {
      // Arrange- no criterion is set, so only the named enemy can be why it hunts something.
      const data = slay({ id: 7 });

      // Act
      const result = huntsNothing(data);

      // Assert
      expect(result)
        .toBe(false);
    });

    it('has something to hunt when it names no enemy but says which mutants count', () =>
    {
      // Arrange
      const data = slay({ mutant: true });

      // Act
      const result = huntsNothing(data);

      // Assert
      expect(result)
        .toBe(false);
    });

    it('hunts nothing when it names no enemy and sets no criterion', () =>
    {
      // Arrange
      const data = slay();

      // Act
      const result = huntsNothing(data);

      // Assert
      expect(result)
        .toBe(true);
    });
  });

  describe('needsLabel', () =>
  {
    it('never needs one for a hunt that names an enemy, even with no label at all', () =>
    {
      // Arrange- every mutant criterion is set too, so only the named enemy can be why no label is needed.
      const data = slay({ id: 7, mutant: true, minTier: 3, label: '' });

      // Act
      const result = needsLabel(data);

      // Assert
      expect(result)
        .toBe(false);
    });

    it('needs one for a mutant hunt whose label is only spaces', () =>
    {
      // Arrange
      const data = slay({ mutant: true, label: '   ' });

      // Act
      const result = needsLabel(data);

      // Assert
      expect(result)
        .toBe(true);
    });

    it('needs none for a mutant hunt that names its targets', () =>
    {
      // Arrange
      const data = slay({ mutant: true, label: 'striped beasts' });

      // Act
      const result = needsLabel(data);

      // Assert
      expect(result)
        .toBe(false);
    });
  });

  describe('huntOneEnemy', () =>
  {
    it('keeps the enemy and amount, and clears every mutant criterion and the label', () =>
    {
      // Arrange- a mutant hunt with every criterion set, that already had an enemy picked as well.
      const data = slay({ id: 7, amount: 3, minTier: 3, mutant: true, stateIds: [ 376 ], label: 'striped beasts' });

      // Act
      const result = huntOneEnemy(data);

      // Assert
      expect(result)
        .toEqual({ id: 7, amount: 3, minTier: 0, mutant: false, stateIds: [], label: '' });
    });
  });

  describe('huntMutants', () =>
  {
    it('clears the enemy and counts mutants, keeping the amount, criteria and label it already has', () =>
    {
      // Arrange- a hunt for one enemy that still carries a tier and a label from before.
      const data = slay({ id: 7, amount: 3, minTier: 2, label: 'striped beasts' });

      // Act
      const result = huntMutants(data);

      // Assert
      expect(result)
        .toEqual({ id: -1, amount: 3, minTier: 2, mutant: true, stateIds: [], label: 'striped beasts' });
    });

    it('applies the given changes, and still names no enemy and counts mutants whatever they say', () =>
    {
      // Arrange- the changes try to name an enemy and stop counting mutants, and both have to lose.
      const data = slay({ mutant: true, minTier: 3 });

      // Act
      const result = huntMutants(data, { id: 9, mutant: false, minTier: 0, stateIds: [ 386 ] });

      // Assert
      expect(result)
        .toEqual({ id: -1, amount: 10, minTier: 0, mutant: true, stateIds: [ 386 ], label: '' });
    });
  });

  describe('minTierFrom', () =>
  {
    it('writes the tier that was typed', () =>
    {
      // Arrange
      const typed = '3';

      // Act
      const result = minTierFrom(typed);

      // Assert
      expect(result)
        .toBe(3);
    });

    it('writes no tier for something that is not a number', () =>
    {
      // Arrange- an emptied field.
      const typed = '';

      // Act
      const result = minTierFrom(typed);

      // Assert
      expect(result)
        .toBe(0);
    });

    it('writes no tier for anything below none', () =>
    {
      // Arrange
      const typed = '-2';

      // Act
      const result = minTierFrom(typed);

      // Assert
      expect(result)
        .toBe(0);
    });
  });

  describe('affixStates', () =>
  {
    it('offers prefix and suffix states, in database order, and nothing else', () =>
    {
      // Arrange- a plain state on either side of the affixes, which has to be left out.
      const plain = state(7, false, false);
      const prefix = state(303, true, false);
      const suffix = state(376, false, true);
      const states = [ plain, prefix, state(8, false, false), suffix ];

      // Act
      const result = affixStates(states);

      // Assert
      expect(result)
        .toEqual([ prefix, suffix ]);
    });
  });

  describe('stateIdsOf', () =>
  {
    it('writes the picked states\' ids in ascending order, whatever order they were picked in', () =>
    {
      // Arrange
      const picked = [ { id: 386 }, { id: 303 }, { id: 376 } ];

      // Act
      const result = stateIdsOf(picked);

      // Assert
      expect(result)
        .toEqual([ 303, 376, 386 ]);
    });
  });

  describe('slayTargetName', () =>
  {
    const enemies = [ { id: 6, name: 'Reapy' }, { id: 7, name: '!Kapn\' Kappa' } ];

    it('goes by the name of the enemy the objective names, never by its label', () =>
    {
      // Arrange- the near-miss enemy beside it has to be passed over, and the label ignored.
      const data = slay({ id: 7, label: 'mutants' });

      // Act
      const result = slayTargetName(data, enemies);

      // Assert
      expect(result)
        .toBe('!Kapn\' Kappa');
    });

    it('goes by nothing when the enemy it names is not in the database', () =>
    {
      // Arrange
      const data = slay({ id: 99, label: 'mutants' });

      // Act
      const result = slayTargetName(data, enemies);

      // Assert
      expect(result)
        .toBe('');
    });

    it('goes by its own label when it names no enemy', () =>
    {
      // Arrange
      const data = slay({ mutant: true, label: 'striped beasts' });

      // Act
      const result = slayTargetName(data, enemies);

      // Assert
      expect(result)
        .toBe('striped beasts');
    });
  });
});
