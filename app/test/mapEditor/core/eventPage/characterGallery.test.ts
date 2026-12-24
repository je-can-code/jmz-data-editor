import { describe, expect, it } from 'vitest';
import {
  chosenRowOf,
  galleryLabel,
  galleryRows,
  isChosenCharacter,
} from '../../../../src/mapEditor/core/eventPage/characterGallery.ts';

/*
 * The character gallery lays a whole characters folder out as rows an author scans by eye, so its layout owes them
 * two things: every character appears exactly once, in the folder's own order, and a sheet of eight still reads as one
 * sheet, its two rows of four on rows of their own, rather than running on among its big neighbors. It also owes the
 * gallery an answer to "which character is already chosen" that agrees with RMMZ: a big sheet holds one character and
 * no index is ever read for it, while on a sheet of eight only the exact character is chosen. The rows it opens on and
 * the names its buttons carry both follow from those answers.
 */
describe('galleryRows', () =>
{
  it('packs big sheets as many to a row as fit, in their own order, starting a row only when one fills', () =>
  {
    // Arrange: five big sheets, one of them an object sheet, four to a row.
    const sheets = [ '$Hero', '$Heroine', '!$Chest', '$Guard', '$Cat' ];

    // Act.
    const rows = galleryRows(sheets, 4);

    // Assert.
    expect(rows)
      .toStrictEqual([
        [
          { characterName: '$Hero', characterIndex: 0 },
          { characterName: '$Heroine', characterIndex: 0 },
          { characterName: '!$Chest', characterIndex: 0 },
          { characterName: '$Guard', characterIndex: 0 },
        ],
        [ { characterName: '$Cat', characterIndex: 0 } ],
      ]);
  });

  it('gives a sheet of eight its own two rows of four, breaking the run of big sheets around it', () =>
  {
    // Arrange: a sheet of eight between two big sheets, with room for six across.
    const sheets = [ '$Hero', 'People1', '$Cat' ];

    // Act.
    const rows = galleryRows(sheets, 6);

    // Assert: the big sheets never share a row with the sheet of eight, and its characters keep their order.
    expect(rows.map(row => row.map(galleryLabel)))
      .toStrictEqual([
        [ '$Hero' ],
        [ 'People1 1', 'People1 2', 'People1 3', 'People1 4' ],
        [ 'People1 5', 'People1 6', 'People1 7', 'People1 8' ],
        [ '$Cat' ],
      ]);
  });

  it('lays out no rows for no sheets', () =>
  {
    // Arrange: nothing to lay out.

    // Act.
    const rows = galleryRows([], 6);

    // Assert.
    expect(rows)
      .toStrictEqual([]);
  });
});

describe('isChosenCharacter', () =>
{
  it('chooses the exact character on a sheet of eight, not its neighbor and not its twin on another sheet', () =>
  {
    // Arrange: the sixth character of People1 is chosen.
    const candidates = [
      { characterName: 'People1', characterIndex: 5 },
      { characterName: 'People1', characterIndex: 4 },
      { characterName: 'People2', characterIndex: 5 },
    ];

    // Act.
    const chosen = candidates.map(character => isChosenCharacter(character, 'People1', 5));

    // Assert.
    expect(chosen)
      .toStrictEqual([ true, false, false ]);
  });

  it('chooses a big sheet by its name alone, whatever index is stored beside it', () =>
  {
    // Arrange: a big sheet chosen with a leftover index, beside a sheet whose name only starts the same.
    const candidates = [
      { characterName: '$Hero', characterIndex: 0 },
      { characterName: '$Heroine', characterIndex: 0 },
    ];

    // Act.
    const chosen = candidates.map(character => isChosenCharacter(character, '$Hero', 3));

    // Assert.
    expect(chosen)
      .toStrictEqual([ true, false ]);
  });
});

describe('chosenRowOf', () =>
{
  /**
   * Five big sheets, two to a row.
   * @returns {ReturnType<typeof galleryRows>} The rows.
   */
  const fiveSheets = () => galleryRows([ '$Hero', '$Heroine', '$Guard', '$Cat', '$Dog' ], 2);

  it('finds the row holding the chosen character', () =>
  {
    // Arrange.
    const rows = fiveSheets();

    // Act.
    const row = chosenRowOf(rows, '$Cat', 0);

    // Assert: the fourth sheet sits on the second row.
    expect(row)
      .toBe(1);
  });

  it('finds no row when nothing is chosen, or the chosen sheet is not among the rows', () =>
  {
    // Arrange.
    const rows = fiveSheets();

    // Act.
    const found = [ chosenRowOf(rows, '', 0), chosenRowOf(rows, '$Ghost', 0) ];

    // Assert.
    expect(found)
      .toStrictEqual([ -1, -1 ]);
  });
});

describe('galleryLabel', () =>
{
  it('names a big sheet\'s character by the sheet alone, and a sheet of eight\'s by the sheet and its place, from one', () =>
  {
    // Arrange: a big sheet, and the fifth character of a sheet of eight.
    const characters = [
      { characterName: '$m_kappa', characterIndex: 0 },
      { characterName: 'People1', characterIndex: 4 },
    ];

    // Act.
    const labels = characters.map(galleryLabel);

    // Assert.
    expect(labels)
      .toStrictEqual([ '$m_kappa', 'People1 5' ]);
  });
});
