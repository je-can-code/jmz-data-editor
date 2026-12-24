import { isJsonObject, type JsonObject, type JsonValue } from '../../core/model/json.ts';
import type { SkyWeather } from '../../core/renderer/weatherLayer.ts';
import { entryOf } from './weatherConfig.ts';
import type { WeatherDeclaration } from './weatherTags.ts';

/**
 * The climates block of J-Weather's config as the server serves it, each climate's table by name, as J-Weather-Time
 * reads it (J.WEATHER.EXT.TIME.Metadata.climates): unchecked, since the plugin checks nothing of it either, and reads
 * each table as it finds it.
 */
type ClimateTables = Readonly<Record<string, JsonValue>>;

/**
 * No climates at all, as a config without a climates block holds, and as the editor reads one it cannot.
 */
const NO_CLIMATES: ClimateTables = {};

/**
 * Reads the climates block out of J-Weather's config as served: the table of climates by name, or none for a config
 * holding no such table.
 * @param {JsonValue | undefined} block The config's climates block, or undefined when it has none.
 * @returns {ClimateTables} The climates.
 */
const climatesFrom = (block: JsonValue | undefined): ClimateTables =>
{
  return block !== undefined && isJsonObject(block)
    ? block
    : NO_CLIMATES;
};

/**
 * Finds the table a climate the map names answers the sky by (ClimateCurves.climateFor): none for a map naming none,
 * and none for a name the config does not know, so that map holds the strength it would have had with no climate, as it
 * does in the game after the plugin warns of it. A climate the config holds as anything but a table has no opinion
 * either, as the plugin finds nothing to read in it.
 * @param {string | null} name The climate the map names, or null for none.
 * @param {ClimateTables} climates The config's climates.
 * @returns {JsonObject | null} The climate's table, or null when there is none to apply.
 */
const climateFor = (name: string | null, climates: ClimateTables): JsonObject | null =>
{
  if (name === null)
  {
    return null;
  }

  const climate = entryOf(climates, name);
  return climate !== undefined && isJsonObject(climate)
    ? climate
    : null;
};

/**
 * Reads one entry out of a climate's table (ClimateCurves.lookUp): what the table says for a sky's condition, or for a
 * strength, or nothing when it has no such table or says nothing for that key. What it says is a strength's name, read
 * as the property name it is looked up by, as J-Weather then looks it up among a look's strengths.
 * @param {JsonValue | undefined} table The table, byType or byIntensity, or undefined when the climate declared none.
 * @param {string} key The condition or the strength looked up.
 * @returns {string | null} The strength the table names, or null when it has nothing to say.
 */
const lookUp = (table: JsonValue | undefined, key: string): string | null =>
{
  if (table === undefined || isJsonObject(table) === false)
  {
    return null;
  }

  const found = entryOf(table, key);
  return found === undefined || found === null
    ? null
    : String(found);
};

/**
 * Has a look a map names answer the sky through the climate the map names, as J-Weather-Time has it (ClimateCurves.apply):
 * a look holds a steady strength, the one the map names or its middle one, so a climate is the only way for it to rise
 * and fall with the sky at all, and a map naming none follows the sky as it is, climate or not. A strength the map names
 * outranks its climate, as the more particular thing to have said; under a roof, or with no sky driven, there is no sky to
 * answer; and a map naming no climate, or one the config does not know, holds steady too. Otherwise the climate answers by
 * the sky's condition first, since how clear the sky is is no amount, then by the sky's strength, then by its own default,
 * and with nothing to say about any of those, the sky's own strength stands.
 * @param {WeatherDeclaration} declaration What the map's note says.
 * @param {SkyWeather | null} sky What the sky is doing, or null when nothing drives one.
 * @param {string} authoredIntensity The strength J-Weather settled on for the map's look, from its note alone.
 * @param {ClimateTables} climates The config's climates.
 * @returns {string} The strength the map's look runs at.
 */
const climateIntensity = (declaration: WeatherDeclaration, sky: SkyWeather | null, authoredIntensity: string, climates: ClimateTables): string =>
{
  // a strength the map named outright is the last word, and no climate argues with it.
  if (declaration.intensity !== null)
  {
    return authoredIntensity;
  }

  // under a roof there is no sky to answer, and with none driven there is nothing to answer.
  if (declaration.hasSky === false || sky === null)
  {
    return authoredIntensity;
  }

  const climate = climateFor(declaration.climate, climates);
  if (climate === null)
  {
    return authoredIntensity;
  }

  // from here the place answers the sky, so the sky's own condition and strength are read, never the steady one.
  const byType = lookUp(climate['byType'], sky.type);
  if (byType !== null)
  {
    return byType;
  }

  const byIntensity = lookUp(climate['byIntensity'], sky.intensity);
  if (byIntensity !== null)
  {
    return byIntensity;
  }

  // a climate silent about this sky falls back to its own default, or failing that to the sky's strength.
  const fallback = climate['default'];
  return fallback === undefined
    ? sky.intensity
    : String(fallback);
};

export { climateFor, climateIntensity, climatesFrom, NO_CLIMATES };
export type { ClimateTables };
