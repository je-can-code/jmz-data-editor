/**
 * The shape of `data/config.omni.json`, the Omnipedia's configuration, and the decisions the board makes about what
 * gets written.
 *
 * Today the file holds the Monsterpedia's pages. Each page lists one kind of entry, which an enemy names on its own row:
 * the ordinary monsters on one page, the crates and trees and ore on another. A page is a key, the name shown above
 * the list while it is open, an icon, and whether its entries show their stats. Their order is the order the game
 * flips between them, and the first is the page the Monsterpedia opens on, so moving a page is as much an edit as
 * renaming one.
 */

/**
 * One page of the Monsterpedia: the key enemies name it by, the name it shows, its icon, and whether its entries show
 * their stats.
 */
type MonsterTypeDefinition = {
  key: string;
  name: string;
  iconIndex: number;
  showsStats: boolean;
};

/**
 * The whole file: the Monsterpedia's pages, in the order the game flips between them.
 */
type OmniConfigRoot = {
  monsterTypes: MonsterTypeDefinition[];
};

/**
 * The key a new page starts from, before it is told apart from any page already using it.
 */
const NEW_MONSTER_TYPE_KEY = 'newType';

/**
 * Fills out one page so every field is present in memory.
 *
 * A page that never said whether its entries show their stats leaves them out, because that is how the game reads it:
 * J-OMNI-Monsters shows stats only on a page that says it does.
 * @param {unknown} source One authored page.
 * @param {number} index Its position in the file, used to key a page that has no key.
 * @returns {MonsterTypeDefinition} A fully populated page.
 */
const hydrateMonsterType = (source: unknown, index: number): MonsterTypeDefinition =>
{
  const authored = (source ?? {}) as Partial<MonsterTypeDefinition>;

  return {
    key: String(authored.key ?? `type_${String(index)}`),
    name: String(authored.name ?? ''),
    iconIndex: Number(authored.iconIndex ?? 0),
    showsStats: Boolean(authored.showsStats ?? false),
  };
};

/**
 * Fills out the whole file, so the board never has to ask whether a field was written.
 * @param {unknown} source The parsed contents of the configuration file.
 * @returns {OmniConfigRoot} Every page, fully populated.
 */
const hydrateOmniConfig = (source: unknown): OmniConfigRoot =>
{
  const authored = (source ?? {}) as Partial<{ monsterTypes: unknown }>;

  if (!Array.isArray(authored.monsterTypes))
  {
    return { monsterTypes: [] };
  }

  return { monsterTypes: authored.monsterTypes.map(hydrateMonsterType) };
};

/**
 * The content of a new, empty page: no name, no icon, and its entries showing their stats. It carries the seed key,
 * which the list tools replace with one no other page uses, so adding a page can never take over one enemies
 * already name.
 * @returns {MonsterTypeDefinition} The new page.
 */
const createMonsterType = (): MonsterTypeDefinition =>
{
  return {
    key: NEW_MONSTER_TYPE_KEY,
    name: '',
    iconIndex: 0,
    showsStats: true,
  };
};

export {
  createMonsterType,
  hydrateMonsterType,
  hydrateOmniConfig,
  NEW_MONSTER_TYPE_KEY,
};
export type {
  MonsterTypeDefinition,
  OmniConfigRoot,
};
