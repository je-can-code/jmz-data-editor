import { describe, expect, it } from 'vitest';
import {
  createMonsterType,
  hydrateMonsterType,
  hydrateOmniConfig,
} from '@core/domain/valueObjects/omni-config.ts';

/**
 * The Omnipedia board writes back the whole file, and the game reads it the moment it boots, so what the board holds
 * in memory is what the Monsterpedia shows next launch. Two things decide that, and both fail quietly:
 *
 *   - reading: every page has to come through with all four of its fields, so the board never saves a page with
 *     something missing that the game then refuses to boot over
 *   - adding: a new page starts empty and showing its stats, under the seed key the list tools mint its own key
 *     from, which they keep clear of every key another page uses
 *
 * Moving pages is the list tools' Move, tested with them.
 */
describe('hydrateOmniConfig', () =>
{
  it('reads a file without a list of pages as no pages at all', () =>
  {
    // Arrange - a file the editor never wrote, holding an object where the list belongs.
    const source = { monsterTypes: { key: 'enemy' } };

    // Act
    const config = hydrateOmniConfig(source);

    // Assert
    expect(config)
      .toEqual({ monsterTypes: [] });
  });

  it('carries every page through as written, in the order written', () =>
  {
    // Arrange - one page showing stats and one leaving them out, so neither value can stand in for the other.
    const source = {
      monsterTypes: [
        { key: 'enemy', name: 'Monsterpedia', iconIndex: 14, showsStats: true },
        { key: 'destructible', name: 'Destructapedia', iconIndex: 216, showsStats: false },
      ],
    };

    // Act
    const config = hydrateOmniConfig(source);

    // Assert
    expect(config)
      .toEqual({
        monsterTypes: [
          { key: 'enemy', name: 'Monsterpedia', iconIndex: 14, showsStats: true },
          { key: 'destructible', name: 'Destructapedia', iconIndex: 216, showsStats: false },
        ],
      });
  });
});

describe('hydrateMonsterType', () =>
{
  it('keys a page with no key after its place in the file, with no name, no icon, and its stats left out', () =>
  {
    // Arrange - a hand-edited entry missing every field.
    const source = {};

    // Act
    const monsterType = hydrateMonsterType(source, 2);

    // Assert
    expect(monsterType)
      .toEqual({ key: 'type_2', name: '', iconIndex: 0, showsStats: false });
  });
});

describe('createMonsterType', () =>
{
  it('starts a new page empty and showing its stats, under the seed key', () =>
  {
    // Arrange- nothing; a new page depends on nothing already in the file.

    // Act
    const added = createMonsterType();

    // Assert
    expect(added)
      .toEqual({ key: 'newType', name: '', iconIndex: 0, showsStats: true });
  });
});
