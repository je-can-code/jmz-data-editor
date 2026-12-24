import { describe, expect, it } from 'vitest';
import {
  BLANK_ACTOR_ROW,
  BLANK_ARMOR_ROW,
  BLANK_CLASS_ROW,
  BLANK_ENEMY_ROW,
  BLANK_ITEM_ROW,
  BLANK_SKILL_ROW,
  BLANK_STATE_ROW,
  BLANK_WEAPON_ROW,
} from '@services/rows/RowClear.ts';
import { locateGameProject, readDataFile } from '../../support/gameProject.ts';

/*
 * Every table's blank row, held against the game's own rows of that table.
 *
 * A row an author adds or clears is the table's blank row, and it is saved like any other. The server reads a table
 * strictly, refusing the whole save over one field it does not know, so a single stray field in a blank row leaves its
 * table unsaveable from the moment an author adds a row to it, and nothing says why. So every field a blank row holds
 * must be one the game's own rows of that table hold.
 *
 * It reads each table straight from the game's files, never writing to them, from the project JMZ_PROJECT_ROOT names, or
 * the sibling checkout, and skips when neither is there.
 */
const project = locateGameProject();

/**
 * Every table the editor adds and clears rows of, by its file, with its blank row.
 */
const TABLES: readonly [ string, object ][] = [
  [ 'Actors.json', BLANK_ACTOR_ROW ],
  [ 'Classes.json', BLANK_CLASS_ROW ],
  [ 'Skills.json', BLANK_SKILL_ROW ],
  [ 'Items.json', BLANK_ITEM_ROW ],
  [ 'Weapons.json', BLANK_WEAPON_ROW ],
  [ 'Armors.json', BLANK_ARMOR_ROW ],
  [ 'Enemies.json', BLANK_ENEMY_ROW ],
  [ 'States.json', BLANK_STATE_ROW ],
];

/**
 * Lists every field any row of a shipped table holds, past the empty first entry every table opens with.
 * @param {string} root The project root.
 * @param {string} file The table's file.
 * @returns {Set<string>} The fields.
 */
const shippedFieldsOf = (root: string, file: string): Set<string> =>
{
  const rows = readDataFile(root, file) as (Record<string, unknown> | null)[];
  return new Set(rows.flatMap(row => (row === null ? [] : Object.keys(row))));
};

describe.skipIf(project === null)('every table\'s blank row', () =>
{
  it('holds only fields the game\'s own rows of its table hold', () =>
  {
    // Arrange: each table's blank row, beside every field the game's own rows of it hold.
    const tables = TABLES.map(([ file, blank ]) => ({ file, blank, shipped: shippedFieldsOf(project as string, file) }));

    // Act.
    const strays = tables.flatMap(({ file, blank, shipped }) => Object.keys(blank)
      .filter(field => shipped.has(field) === false)
      .map(field => `${file} ${field}`));

    // Assert: eight tables, each holding rows with fields of their own, and not one stray field among the blank rows.
    expect([ tables.length, tables.every(({ shipped }) => shipped.size > 5), strays ])
      .toStrictEqual([ 8, true, [] ]);
  });
});
