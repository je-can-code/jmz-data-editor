import { describe, expect, it } from 'vitest';
import { ALLY_AI_PRESET_GROUPS, ALLY_AI_PRESET_OPTIONS, DEFAULT_ALLY_AI_PRESET, allyAiPresetLabel } from '@core/enums/AllyAiPreset.ts';
import { DefaultAiParser } from '@services/parsers/DefaultAiParser.ts';

/**
 * The Actors board draws one card per ally AI preset, and a click writes that card's value into the note. The
 * catalog owes the board one thing above all: every value it offers is one the game actually reads. A card whose
 * value the game ignores would look chosen in the editor while the ally quietly fights as a Generalist. It also
 * names a preset for the "your class sets ..." line, and names nothing for a value the game does not know.
 */
describe('ALLY_AI_PRESET_OPTIONS', () =>
{
  it('offers ten presets, each one the game reads back exactly as written', () =>
  {
    // Arrange- nothing beyond the catalog itself.
    const values = ALLY_AI_PRESET_OPTIONS.map(option => option.value);

    // Act
    const readBack = values.map(value => DefaultAiParser.read(DefaultAiParser.write('', value)));

    // Assert
    expect(readBack)
      .toEqual([
        'berserker',
        'guardian',
        'vanguard',
        'war-priest',
        'skirmisher',
        'generalist',
        'cleric',
        'artillery',
        'wizard',
        'medic',
      ]);
  });

  it('holds the default among its presets', () =>
  {
    // Arrange- nothing beyond the catalog itself.
    const values = ALLY_AI_PRESET_OPTIONS.map(option => option.value);

    // Act
    const holdsDefault = values.includes(DEFAULT_ALLY_AI_PRESET);

    // Assert
    expect(holdsDefault)
      .toBe(true);
  });
});

describe('allyAiPresetLabel', () =>
{
  it('names a preset the game knows', () =>
  {
    // Arrange- a preset from the middle of the catalog, so a lookup that always took the first would fail.
    const value = 'war-priest';

    // Act
    const label = allyAiPresetLabel(value);

    // Assert
    expect(label)
      .toBe('War Priest');
  });

  it('names nothing for a spelling the game does not know', () =>
  {
    // Arrange
    const value = 'warpriest';

    // Act
    const label = allyAiPresetLabel(value);

    // Assert
    expect(label)
      .toBe('');
  });
});

/**
 * The board lays the presets out a row per spacing, headed by the spacing's name, so every preset has to land in the
 * row it fights in, frontline first, and in the catalog's own order within it.
 */
describe('ALLY_AI_PRESET_GROUPS', () =>
{
  it('rows every preset under its own spacing, frontline first, in catalog order', () =>
  {
    // Arrange- nothing beyond the catalog itself.

    // Act
    const rows = ALLY_AI_PRESET_GROUPS.map(group => [ group.label, group.presets.map(option => option.value) ]);

    // Assert
    expect(rows)
      .toEqual([
        [ 'Frontline', [ 'berserker', 'guardian', 'vanguard', 'war-priest' ] ],
        [ 'Midline', [ 'skirmisher', 'generalist', 'cleric' ] ],
        [ 'Backline', [ 'artillery', 'wizard', 'medic' ] ],
      ]);
  });
});
