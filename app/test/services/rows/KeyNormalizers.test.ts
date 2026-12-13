import { describe, expect, it } from 'vitest';
import { CLEAN_KEY_LISTS, KeyNormalizers } from '@services/rows/KeyNormalizers.ts';
import { RowKeys } from '@services/rows/RowKeys.ts';

/**
 * Five lists clean their keys as they are typed, because the game's tags read only some characters. `KeyNormalizers`
 * owes them each list's exact cleaning, and the five lists owe one more thing together: a key the list tools mint for
 * a new row, or for a clone, comes out of that list's cleaning unchanged. Otherwise the first keystroke in a freshly
 * added row's key field would silently rewrite the key, and a key minted to be unique could collide on the way.
 */
describe('KeyNormalizers.word', () =>
{
  it('keeps letters, digits and underscores, lowercased', () =>
  {
    // Arrange
    const typed = 'Red-Meat 2_x!';

    // Act
    const cleaned = KeyNormalizers.word(typed);

    // Assert
    expect(cleaned)
      .toBe('redmeat2_x');
  });
});

describe('KeyNormalizers.wordOrHyphen', () =>
{
  it('keeps letters, digits, underscores and hyphens, lowercased', () =>
  {
    // Arrange
    const typed = 'Red-Meat 2_x!';

    // Act
    const cleaned = KeyNormalizers.wordOrHyphen(typed);

    // Assert
    expect(cleaned)
      .toBe('red-meat2_x');
  });
});

describe('KeyNormalizers.wordDotOrHyphen', () =>
{
  it('keeps letters, digits, underscores, dots and hyphens, lowercased', () =>
  {
    // Arrange
    const typed = 'Ask Millie-2_v1.5!';

    // Act
    const cleaned = KeyNormalizers.wordDotOrHyphen(typed);

    // Assert
    expect(cleaned)
      .toBe('askmillie-2_v1.5');
  });
});

describe('KeyNormalizers.letters', () =>
{
  it('keeps letters alone, lowercased', () =>
  {
    // Arrange
    const typed = 'Red-Meat 2_x!';

    // Act
    const cleaned = KeyNormalizers.letters(typed);

    // Assert
    expect(cleaned)
      .toBe('redmeatx');
  });
});

describe('CLEAN_KEY_LISTS', () =>
{
  it('mints new keys each list\'s cleaning leaves unchanged', () =>
  {
    // Arrange- every list already holding its seed, so the minted key carries a suffix.
    const lists = Object.values(CLEAN_KEY_LISTS);

    // Act
    const unchanged = lists.map(({ seed, normalize }) =>
    {
      const minted = seed === CLEAN_KEY_LISTS.foodGroups.seed
        ? RowKeys.uniqueLetters(seed, new Set([ seed ]))
        : RowKeys.unique(seed, new Set([ seed ]));
      return normalize(minted) === minted;
    });

    // Assert
    expect(unchanged)
      .toEqual([ true, true, true, true, true, true ]);
  });

  it('mints clone keys each list\'s cleaning leaves unchanged', () =>
  {
    // Arrange- a clone of each list's seed, its own clone seed already taken.
    const lists = Object.values(CLEAN_KEY_LISTS);

    // Act
    const unchanged = lists.map(({ seed, normalize }) =>
    {
      const minted = seed === CLEAN_KEY_LISTS.foodGroups.seed
        ? RowKeys.uniqueLetters(`${seed}copy`, new Set([ `${seed}copy` ]))
        : RowKeys.unique(RowKeys.cloneSeed(seed), new Set([ RowKeys.cloneSeed(seed) ]));
      return normalize(minted) === minted;
    });

    // Assert
    expect(unchanged)
      .toEqual([ true, true, true, true, true, true ]);
  });
});
