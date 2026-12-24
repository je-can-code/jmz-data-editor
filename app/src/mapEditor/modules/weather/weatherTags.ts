import { skyFollowsClock } from '../lighting/skyTag.ts';

/**
 * What a map's note says about its weather, as J-Weather reads it on arrival (MapWeatherResolver#declarationFor), with
 * what J-Weather-Time reads beside it: whether it opts out of weather altogether, the look it names, if any, the strength
 * it names that look at, if any, whether the sky can be seen from it, and the climate it answers the sky through, if any.
 */
type WeatherDeclaration = {
  /**
   * True when the note opts out of weather, whatever else it says.
   */
  readonly suppressed: boolean;

  /**
   * The look the note names, exactly as written, or null when it names none.
   */
  readonly preset: string | null;

  /**
   * The strength the note names its look at, in small letters, as every look's strengths are kept, or null when it names
   * none, and the look holds its middle one. It means nothing on a map naming no look.
   */
  readonly intensity: string | null;

  /**
   * Whether the sky can be seen from the map: false for one the game keeps from the clock's tint, a cave or an interior.
   */
  readonly hasSky: boolean;

  /**
   * The climate the note names, exactly as written, which has a look the map names answer the sky while it names no
   * strength of its own, or null when it names none, as every Chef Adventure map does.
   */
  readonly climate: string | null;
};

/**
 * The weather tag exactly as J-Weather declares it (J.WEATHER.RegExp.Weather): a look's name after the colon and at most
 * one space, starting with a letter and going on in letters, digits, underscores and hyphens, closed at once. Case does
 * not matter to the tag, but the name is looked up as written.
 *
 * <pre>
 * Structure:
 *  <weather:PRESET>
 *
 * Example:
 *  <weather:rain>
 *
 * Translation:
 *  This place is rainy.
 * </pre>
 */
const WEATHER_TAG = /<weather:[ ]?([a-zA-Z][a-zA-Z0-9_-]*)>/i;

/**
 * The strength tag exactly as J-Weather declares it (J.WEATHER.RegExp.WeatherIntensity): one of the three strengths
 * every look's ladder holds, after the colon and at most one space, closed at once, the tag and the strength alike in
 * any case. It means nothing on a map naming no look.
 *
 * <pre>
 * Structure:
 *  <weatherIntensity:STRENGTH>
 *
 * Example:
 *  <weatherIntensity:heavy>
 *
 * Translation:
 *  This place's look runs at its heaviest, whatever the sky is doing.
 * </pre>
 */
const WEATHER_INTENSITY_TAG = /<weatherIntensity:[ ]?(light|moderate|heavy)>/i;

/**
 * The opt-out exactly as J-Weather declares it (J.WEATHER.RegExp.NoWeather): the bare tag, any case, nothing inside it.
 *
 * <pre>
 * Structure:
 *  <noWeather>
 *
 * Example:
 *  <noWeather>
 *
 * Translation:
 *  Nothing falls here, whatever the sky is doing.
 * </pre>
 */
const NO_WEATHER_TAG = /<noWeather>/i;

/**
 * The climate tag exactly as J-Weather-Time declares it (J.WEATHER.EXT.TIME.RegExp.Climate): a climate's name after the
 * colon and at most one space, starting with a letter and going on in letters, digits, underscores and hyphens, closed at
 * once. Case does not matter to the tag, but the name is looked up as written.
 *
 * <pre>
 * Structure:
 *  <climate:NAME>
 *
 * Example:
 *  <climate:dreaming>
 *
 * Translation:
 *  This place answers the sky through the dreaming table rather than following it.
 * </pre>
 */
const CLIMATE_TAG = /<climate:[ ]?([a-zA-Z][a-zA-Z0-9_-]*)>/i;

/**
 * How a note is cut into lines, as RPGManager reads a note: any run of line breaks ends a line.
 */
const NOTE_LINES = /[\r\n]+/;

/**
 * Finds the name a tag carries in a map's note, as RPGManager#getStringFromNoteByRegex finds it: line by line, the first
 * tag on a line, and the last line holding one wins, so a note naming two shows the later. A note line need not be the
 * tag alone.
 * @param {string} note The map's note.
 * @param {RegExp} tag The tag, its name captured first.
 * @returns {string | null} The name as written, or null when the note names none.
 */
const lastNameOf = (note: string, tag: RegExp): string | null =>
{
  let name: string | null = null;
  note.split(NOTE_LINES).forEach(line =>
  {
    const match = tag.exec(line);
    if (match !== null)
    {
      [ , name ] = match;
    }
  });

  return name;
};

/**
 * Finds the look a map's note names, as RPGManager#getStringFromNoteByRegex finds it for J-Weather: line by line, the
 * first tag on a line, and the last line holding one wins, so a note naming two looks shows the later. A note line need
 * not be the tag alone.
 * @param {string} note The map's note.
 * @returns {string | null} The look's name as written, or null when the note names none.
 */
const weatherPresetOf = (note: string): string | null =>
{
  return lastNameOf(note, WEATHER_TAG);
};

/**
 * Finds the strength a map's note names its look at, as J-Weather finds it on arrival
 * (MapWeatherResolver.namedIntensityOf, through RPGManager#getStringFromNoteByRegex), exactly as the look is found: line
 * by line, the last line holding one winning. It comes back in small letters, as the plugin hands it on, since the tag
 * reads Heavy and heavy as the one strength every look keeps as heavy.
 * @param {string} note The map's note.
 * @returns {string | null} The strength, in small letters, or null when the note names none.
 */
const weatherIntensityOf = (note: string): string | null =>
{
  const named = lastNameOf(note, WEATHER_INTENSITY_TAG);
  return named === null
    ? null
    : named.toLowerCase();
};

/**
 * Finds the climate a map's note names, as J-Weather-Time finds it on arrival (MapWeatherResolver.declarationFor, through
 * RPGManager#getStringFromNoteByRegex), exactly as the look is found: line by line, the last line holding one winning.
 * @param {string} note The map's note.
 * @returns {string | null} The climate's name as written, or null when the note names none.
 */
const climateOf = (note: string): string | null =>
{
  return lastNameOf(note, CLIMATE_TAG);
};

/**
 * Reports whether a map's note opts out of weather, as RPGManager#checkForBooleanFromNoteByRegex reads it for J-Weather:
 * any line holding the tag anywhere.
 * @param {string} note The map's note.
 * @returns {boolean} True when the note opts out.
 */
const suppressesWeather = (note: string): boolean =>
{
  return note.split(NOTE_LINES).some(line => NO_WEATHER_TAG.test(line));
};

/**
 * Reads what a map's note says about its weather, as J-Weather does on arrival: the opt-out, the look it names, the
 * strength it names that look at, and whether the sky can be seen from it, which J-Weather reads from the same tag
 * J-Lighting-Time keeps a cave from the clock's tint with; and the climate it names, which J-Weather-Time reads beside
 * them. That is everything either plugin reads to decide a map's weather: a map is outdoors, under the sky's weather,
 * exactly when its sky follows the clock.
 * @param {string} note The map's note.
 * @returns {WeatherDeclaration} What the note says.
 */
const weatherDeclarationOf = (note: string): WeatherDeclaration =>
{
  return {
    suppressed: suppressesWeather(note),
    preset: weatherPresetOf(note),
    intensity: weatherIntensityOf(note),
    hasSky: skyFollowsClock(note),
    climate: climateOf(note),
  };
};

export {
  CLIMATE_TAG,
  climateOf,
  NO_WEATHER_TAG,
  suppressesWeather,
  WEATHER_INTENSITY_TAG,
  WEATHER_TAG,
  weatherDeclarationOf,
  weatherIntensityOf,
  weatherPresetOf,
};
export type { WeatherDeclaration };
