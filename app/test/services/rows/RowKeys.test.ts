import { describe, expect, it } from 'vitest';
import { RowKeys } from '@services/rows/RowKeys.ts';

/**
 * `RowKeys` mints the key every row the list tools add or clone is born under, and a key is what the rest of the
 * project points at a row by. It owes the lists three things. A minted key is never one the list already uses, or a
 * new row would quietly take over references meant for an old one. The plain seed wins whenever it is free, so the
 * first new row reads "newQuest" rather than "newQuest1", exactly as the Omnipedia and Tag Lines boards minted keys
 * before the list tools took the job over. And a list whose keys are narrower than usual- letters only, or numbers-
 * gets keys of its own shape, since a key the game reads short is a key that points at the wrong thing.
 */
describe('RowKeys', () =>
{
  describe('unique', () =>
  {
    it('hands back the seed itself when nothing uses it', () =>
    {
      // Arrange- a list using other keys, one of them a near miss on the seed.
      const taken = new Set([ 'newQuest2', 'slime' ]);

      // Act
      const key = RowKeys.unique('newQuest', taken);

      // Assert
      expect(key)
        .toBe('newQuest');
    });

    it('counts up from two when the seed is taken', () =>
    {
      // Arrange
      const taken = new Set([ 'newQuest' ]);

      // Act
      const key = RowKeys.unique('newQuest', taken);

      // Assert
      expect(key)
        .toBe('newQuest2');
    });

    it('takes the first number nothing uses, filling a gap rather than going past it', () =>
    {
      // Arrange- the seed, its 2 and its 4 are taken, leaving 3 free.
      const taken = new Set([ 'newQuest', 'newQuest2', 'newQuest4' ]);

      // Act
      const key = RowKeys.unique('newQuest', taken);

      // Assert
      expect(key)
        .toBe('newQuest3');
    });
  });

  describe('uniqueLetters', () =>
  {
    it('hands back the seed itself when nothing uses it', () =>
    {
      // Arrange
      const taken = new Set([ 'meat' ]);

      // Act
      const key = RowKeys.uniqueLetters('newgroup', taken);

      // Assert
      expect(key)
        .toBe('newgroup');
    });

    it('counts up in letters from "b" when the seed is taken', () =>
    {
      // Arrange
      const taken = new Set([ 'newgroup', 'newgroupb' ]);

      // Act
      const key = RowKeys.uniqueLetters('newgroup', taken);

      // Assert- letters only, so the game's letters-only tag reads the whole key.
      expect(key)
        .toBe('newgroupc');
    });

    it('carries past "z" into two letters', () =>
    {
      // Arrange- the seed and every single-letter suffix from "b" to "z" are taken.
      const singles = Array.from({ length: 25 }, (_unused, offset) => `group${String.fromCharCode(98 + offset)}`);
      const taken = new Set([ 'group', ...singles ]);

      // Act
      const key = RowKeys.uniqueLetters('group', taken);

      // Assert
      expect(key)
        .toBe('groupaa');
    });
  });

  describe('nextNumber', () =>
  {
    it('starts at zero for a list with no numbers', () =>
    {
      // Arrange- nothing taken: an empty list numbers its first row zero, as the teams board always has.
      const taken = new Set<number>();

      // Act
      const next = RowKeys.nextNumber(taken);

      // Assert
      expect(next)
        .toBe(0);
    });

    it('goes one past the highest number, not one past the count', () =>
    {
      // Arrange- three numbers with gaps, so the count (3) and the highest (5) disagree.
      const taken = new Set([ 0, 1, 5 ]);

      // Act
      const next = RowKeys.nextNumber(taken);

      // Assert
      expect(next)
        .toBe(6);
    });

    it('counts only numbers when a string sits among them', () =>
    {
      // Arrange
      const taken = new Set<string | number>([ 2, '99' ]);

      // Act
      const next = RowKeys.nextNumber(taken);

      // Assert
      expect(next)
        .toBe(3);
    });
  });

  describe('cloneSeed', () =>
  {
    it('puts "_copy" after the key being cloned', () =>
    {
      // Arrange- nothing to set up beyond the key itself.
      const key = 'slime';

      // Act
      const seed = RowKeys.cloneSeed(key);

      // Assert
      expect(seed)
        .toBe('slime_copy');
    });
  });
});
