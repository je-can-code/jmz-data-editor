import { sheetGrid } from './eventImage.ts';

/**
 * One character the character gallery offers: a sheet in {@code img/characters}, and which of its characters to show.
 */
type GalleryCharacter = {
  /**
   * The sheet's name, exactly as it would be written to {@code characterName}.
   */
  readonly characterName: string;

  /**
   * Which character on the sheet, 0 to 7; always 0 on a big ({@code $}) sheet, which holds only one.
   */
  readonly characterIndex: number;
};

/**
 * One row of the gallery, its characters left to right.
 */
type GalleryRow = readonly GalleryCharacter[];

/**
 * Lays every sheet's characters out in rows for the gallery, in the sheets' own order. A big sheet's one character
 * shares a row with its big neighbors, as many to a row as fit across. A sheet of eight keeps the shape it has on the
 * sheet, two rows of four, and starts on a row of its own, so its characters always read as one sheet.
 * @param {readonly string[]} sheets The sheets to lay out, by name.
 * @param {number} columns How many characters fit across a row; at least four, the width of a sheet of eight.
 * @returns {readonly GalleryRow[]} The rows, top to bottom.
 */
const galleryRows = (sheets: readonly string[], columns: number): readonly GalleryRow[] =>
{
  const rows: GalleryRow[] = [];
  let run: GalleryCharacter[] = [];

  // a run of big sheets is done when its row is full, or when a sheet of eight needs rows of its own.
  const finishRun = () =>
  {
    if (run.length > 0)
    {
      rows.push(run);
      run = [];
    }
  };

  sheets.forEach(characterName =>
  {
    const grid = sheetGrid(characterName);
    if (grid.big)
    {
      // a big sheet holds one character, and RMMZ never reads an index for it.
      run.push({ characterName, characterIndex: 0 });
      if (run.length === columns)
      {
        finishRun();
      }

      return;
    }

    // a sheet of eight lays out the way it is drawn: its top four characters, then its bottom four.
    finishRun();
    for (let row = 0; row < grid.rows; row++)
    {
      rows.push(Array.from({ length: grid.columns }, (_unused, column) => ({
        characterName,
        characterIndex: row * grid.columns + column,
      })));
    }
  });

  finishRun();
  return rows;
};

/**
 * Says whether a character in the gallery is the one already chosen. A big sheet is chosen by its name alone,
 * whatever index happens to be stored beside it, since RMMZ never reads one; any other sheet needs the index to agree.
 * @param {GalleryCharacter} character The character in the gallery.
 * @param {string} characterName The sheet already chosen, or an empty string for none.
 * @param {number} characterIndex The character already chosen on that sheet.
 * @returns {boolean} True for the chosen character.
 */
const isChosenCharacter = (character: GalleryCharacter, characterName: string, characterIndex: number): boolean =>
{
  // a character on any other sheet is never the chosen one.
  if (character.characterName !== characterName)
  {
    return false;
  }

  return sheetGrid(characterName).big || character.characterIndex === characterIndex;
};

/**
 * Finds the row holding the character already chosen, so the gallery can open on it.
 * @param {readonly GalleryRow[]} rows The gallery's rows.
 * @param {string} characterName The sheet already chosen, or an empty string for none.
 * @param {number} characterIndex The character already chosen on that sheet.
 * @returns {number} The row, or -1 when nothing is chosen or the chosen character is not among the rows.
 */
const chosenRowOf = (rows: readonly GalleryRow[], characterName: string, characterIndex: number): number =>
{
  return rows.findIndex(row => row.some(character => isChosenCharacter(character, characterName, characterIndex)));
};

/**
 * Names a character the way its button reads and its tooltip shows: the sheet's full name, then, on a sheet of
 * eight, which of them it is, counted from one.
 * @param {GalleryCharacter} character The character.
 * @returns {string} The name.
 */
const galleryLabel = (character: GalleryCharacter): string =>
{
  const { characterName, characterIndex } = character;
  return sheetGrid(characterName).big
    ? characterName
    : `${characterName} ${characterIndex + 1}`;
};

export { chosenRowOf, galleryLabel, galleryRows, isChosenCharacter };
export type { GalleryCharacter, GalleryRow };
