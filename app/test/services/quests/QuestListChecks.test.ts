import { describe, expect, it } from 'vitest';
import { categoryDeleteCheck, tagDeleteCheck } from '@services/quests/QuestListChecks.ts';
import OmniCategory = Questopedia.OmniCategory;
import OmniQuest = Questopedia.OmniQuest;
import OmniTag = Questopedia.OmniTag;

/**
 * Deleting a quest category or tag can leave quests pointing at nothing, so both lists check a Delete before it goes
 * ahead. `QuestListChecks` owes the Quest board three things. The last category is never deleted, since every quest
 * is filed under one. Deleting categories or tags that quests use goes ahead, but says how many quests lost one,
 * counting each quest once however many of its tags went. And deleting ones nothing uses says nothing at all.
 */
describe('categoryDeleteCheck', () =>
{
  /**
   * Three categories, and quests filed under the first two.
   */
  const CATEGORIES = [ 'main', 'side', 'hunt' ].map(key => ({ key, name: key, iconIndex: 0 }) as OmniCategory);

  /**
   * Builds a quest filed under a category and carrying tags.
   * @param {string} categoryKey The category.
   * @param {string[]} tagKeys The tags.
   * @returns {OmniQuest} The quest.
   */
  const quest = (categoryKey: string, tagKeys: string[] = []): OmniQuest =>
  {
    return { key: `${categoryKey}-quest`, categoryKey, tagKeys } as unknown as OmniQuest;
  };

  it('refuses to delete every category', () =>
  {
    // Arrange
    const indices = [ 0, 1, 2 ];

    // Act
    const check = categoryDeleteCheck(CATEGORIES, indices, []);

    // Assert
    expect(check)
      .toEqual({ refuse: 'Cannot delete last category; consider modifying it instead.' });
  });

  it('warns how many quests were filed under the one category going', () =>
  {
    // Arrange- two quests under "main", one under its neighbour "side", which stays.
    const quests = [ quest('main'), quest('main'), quest('side') ];

    // Act
    const check = categoryDeleteCheck(CATEGORIES, [ 0 ], quests);

    // Assert
    expect(check)
      .toEqual({ warn: '2 quests had this category applied.' });
  });

  it('warns in the plural when several categories go', () =>
  {
    // Arrange
    const quests = [ quest('main'), quest('side'), quest('hunt') ];

    // Act
    const check = categoryDeleteCheck(CATEGORIES, [ 0, 1 ], quests);

    // Assert
    expect(check)
      .toEqual({ warn: '2 quests had these categories applied.' });
  });

  it('says nothing when no quest is filed under the categories going', () =>
  {
    // Arrange
    const quests = [ quest('main') ];

    // Act
    const check = categoryDeleteCheck(CATEGORIES, [ 2 ], quests);

    // Assert
    expect(check)
      .toEqual({});
  });
});

describe('tagDeleteCheck', () =>
{
  /**
   * Three tags.
   */
  const TAGS = [ 'urgent', 'cooking', 'combat' ].map(key => ({ key, name: key, iconIndex: 0 }) as OmniTag);

  /**
   * Builds a quest carrying tags.
   * @param {string[]} tagKeys The tags.
   * @returns {OmniQuest} The quest.
   */
  const quest = (tagKeys: string[]): OmniQuest =>
  {
    return { key: 'quest', categoryKey: 'main', tagKeys } as unknown as OmniQuest;
  };

  it('warns how many quests carried the one tag going', () =>
  {
    // Arrange- one quest with the tag, one with only its neighbour.
    const quests = [ quest([ 'urgent' ]), quest([ 'cooking' ]) ];

    // Act
    const check = tagDeleteCheck(TAGS, [ 0 ], quests);

    // Assert
    expect(check)
      .toEqual({ warn: '1 quest had this tag applied.' });
  });

  it('counts a quest once, however many of its tags go', () =>
  {
    // Arrange
    const quests = [ quest([ 'urgent', 'cooking' ]), quest([ 'combat' ]) ];

    // Act
    const check = tagDeleteCheck(TAGS, [ 0, 1 ], quests);

    // Assert
    expect(check)
      .toEqual({ warn: '1 quest had these tags applied.' });
  });

  it('says nothing when no quest carries the tags going', () =>
  {
    // Arrange
    const quests = [ quest([ 'cooking' ]) ];

    // Act
    const check = tagDeleteCheck(TAGS, [ 2 ], quests);

    // Assert
    expect(check)
      .toEqual({});
  });
});
