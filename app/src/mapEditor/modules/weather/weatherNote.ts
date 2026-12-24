import { keepsOtherMeta, noteLines, OTHER_TAGS_MISREAD, withLineAdded, withSpanRemoved } from '../../core/properties/noteText.ts';
import { climateOf, NO_WEATHER_TAG, suppressesWeather, WEATHER_INTENSITY_TAG, WEATHER_TAG, weatherIntensityOf, weatherPresetOf } from './weatherTags.ts';

/**
 * One tag naming something as a note writes it, a look or a strength, as its pattern finds it on a line: where it starts
 * and ends in the note, and the name it carries, as written. The name always ends the tag, right before its closing
 * bracket.
 */
type NamingTagSpan = {
  readonly start: number;
  readonly end: number;
  readonly name: string;
};

/**
 * A tag naming one thing about a map's weather, a look or a strength, as the note writer finds and writes it: every one
 * on a line, the line a new one is written as, the name the game reads off one, and the metadata names that are its own.
 */
type NamingTag = {
  /**
   * Every such tag on a line, rather than the first alone, which is all the game reads of a line.
   */
  readonly tags: RegExp;

  /**
   * The tag as a new line writes it, naming the given name.
   */
  readonly lineFor: (name: string) => string;

  /**
   * The name the game reads off a tag.
   */
  readonly nameOf: (tag: NamingTagSpan) => string;

  /**
   * Whether a name in the note's metadata is this tag's, in whatever case it is written.
   */
  readonly isAbout: (key: string) => boolean;
};

/**
 * A map's weather as its settings show it, read from the note as J-Weather reads it on arrival.
 */
type MapWeather = {
  /**
   * The look the game reads, exactly as written, or null for a note naming none.
   */
  readonly preset: string | null;

  /**
   * The strength the game reads for the look, in small letters, or null for a note naming none.
   */
  readonly intensity: string | null;

  /**
   * Whether the note opts out of weather, which outranks any look it names.
   */
  readonly suppressed: boolean;

  /**
   * The climate the note names, exactly as written, or null for a note naming none. While the note names no strength, a
   * climate is what decides how hard its look comes down.
   */
  readonly climate: string | null;

  /**
   * How many looks the note names, read or not: the game reads only the first on the last line naming any.
   */
  readonly tags: number;
};

/**
 * What a written note must give when J-Weather reads it back: the look and the strength, or null for none, and whether
 * it opts out.
 */
type MeantWeather = {
  readonly preset: string | null;
  readonly intensity: string | null;
  readonly suppressed: boolean;
};

/**
 * Every opt-out in a note: any one of them opts the map out, so each must go for the map to have weather again.
 */
const NO_WEATHER_TAGS = new RegExp(NO_WEATHER_TAG.source, 'gi');

/**
 * The opt-out as a note writes it, as J-Weather's own examples write it.
 */
const NO_WEATHER_LINE = '<noWeather>';

/**
 * Why a change was refused when the note it would write reads back as some other weather, or as none.
 */
const WEATHER_MISREAD = 'the game would not read this map\'s weather back as written';

/**
 * The weather tag, naming a look: the name is kept exactly as written, since J-Weather finds the look by it, case and
 * all, and the only metadata names it owns are the weather tag's.
 */
const LOOK_TAG: NamingTag = {
  tags: new RegExp(WEATHER_TAG.source, 'gi'),
  lineFor: name => `<weather:${name}>`,
  nameOf: tag => tag.name,
  isAbout: key => key.toLowerCase() === 'weather',
};

/**
 * The strength tag, naming how hard the look comes down: the game reads its strength in any case, so a tag in capitals
 * reads as the strength in small letters, and the only metadata names it owns are the strength tag's.
 */
const STRENGTH_TAG: NamingTag = {
  tags: new RegExp(WEATHER_INTENSITY_TAG.source, 'gi'),
  lineFor: name => `<weatherIntensity:${name}>`,
  nameOf: tag => tag.name.toLowerCase(),
  isAbout: key => key.toLowerCase() === 'weatherintensity',
};

/**
 * Finds every tag of a kind in a note, line by line as the game cuts it, each with where it sits and the name it carries.
 * @param {string} note The map's note.
 * @param {RegExp} tags Every such tag on a line, its name captured first.
 * @returns {NamingTagSpan[][]} The tags, a list per line, in order; a line holding none has an empty list.
 */
const tagsByLine = (note: string, tags: RegExp): NamingTagSpan[][] =>
{
  return noteLines(note).map(line => [ ...line.text.matchAll(tags) ].map(found =>
  {
    const [ tag, name ] = found;
    const start = line.start + found.index;
    return { start, end: start + tag.length, name };
  }));
};

/**
 * Finds the tag of a kind the game reads, as RPGManager#getStringFromNoteByRegex finds it for J-Weather: the first on a
 * line, from the last line holding any. It is the tag {@link weatherPresetOf} or {@link weatherIntensityOf} reads, with
 * where it sits.
 * @param {string} note The map's note.
 * @param {RegExp} tags Every such tag on a line, its name captured first.
 * @returns {NamingTagSpan | null} The tag, or null when the note holds none.
 */
const gameTagIn = (note: string, tags: RegExp): NamingTagSpan | null =>
{
  const lines = tagsByLine(note, tags).filter(found => found.length > 0);
  const last = lines[lines.length - 1];
  return last === undefined
    ? null
    : last[0];
};

/**
 * Reads a map's weather from its note for the map's weather settings: the look the game reads and the strength it reads
 * for it, whether the note opts out, the climate it names, and how many looks it names.
 * @param {string} note The map's note.
 * @returns {MapWeather} The weather.
 */
const readMapWeather = (note: string): MapWeather =>
{
  return {
    preset: weatherPresetOf(note),
    intensity: weatherIntensityOf(note),
    suppressed: suppressesWeather(note),
    climate: climateOf(note),
    tags: tagsByLine(note, LOOK_TAG.tags).flat().length,
  };
};

/**
 * Reports whether a name in a note's metadata is the opt-out's, in whatever case it is written: the only names opting a
 * map out or back in adds or takes away.
 * @param {string} key The name.
 * @returns {boolean} True for the opt-out's name.
 */
const isNoWeatherName = (key: string): boolean =>
{
  return key.toLowerCase() === 'noweather';
};

/**
 * Hands on a changed note only when J-Weather reads it back as exactly the weather meant, the look, the strength and the
 * opt-out alike, and the engine reads every other tag in it as it did before the change. A tag taken out or added can
 * leave a stray bracket earlier in the note swallowing a tag the change never touched, such as the one saying the map has
 * no sky, and such a change is refused rather than written; so is a look whose tag the game would read as some other
 * look, or as none.
 * @param {string} note The note as it was.
 * @param {string} written The note as it would be written.
 * @param {MeantWeather} meant The weather it must give.
 * @param {(key: string) => boolean} isAbout Whether a name in the metadata is one the change is about.
 * @returns {string} The written note.
 */
const checkedChange = (note: string, written: string, meant: MeantWeather, isAbout: (key: string) => boolean): string =>
{
  const misread = weatherPresetOf(written) !== meant.preset
    || weatherIntensityOf(written) !== meant.intensity
    || suppressesWeather(written) !== meant.suppressed;
  if (misread)
  {
    throw new Error(WEATHER_MISREAD);
  }

  if (keepsOtherMeta(note, written, isAbout) === false)
  {
    throw new Error(OTHER_TAGS_MISREAD);
  }

  return written;
};

/**
 * Takes every tag of a kind out of a note, the last first so each one still sits where it was read. Every one goes, not
 * only the one the game reads: with that one gone, the game would read another instead.
 * @param {string} note The map's note.
 * @param {RegExp} tags Every such tag on a line.
 * @returns {string} The note without them.
 */
const withoutTags = (note: string, tags: RegExp): string =>
{
  return tagsByLine(note, tags)
    .flat()
    .reduceRight((text, tag) => withSpanRemoved(text, tag.start, tag.end), note);
};

/**
 * Takes every opt-out out of a note, the last first so each one still sits where it was read, since any one left would
 * keep the map out of weather.
 * @param {string} note The map's note.
 * @returns {string} The note without them.
 */
const withoutNoWeatherTags = (note: string): string =>
{
  return [ ...note.matchAll(NO_WEATHER_TAGS) ]
    .reduceRight((text, found) => withSpanRemoved(text, found.index, found.index + found[0].length), note);
};

/**
 * Writes a new name over the name a tag carries, and nothing else, the tag's own case and spacing kept.
 * @param {string} note The map's note.
 * @param {NamingTagSpan} tag The tag.
 * @param {string} name The new name.
 * @returns {string} The note with the tag renamed.
 */
const withNameWrittenOver = (note: string, tag: NamingTagSpan, name: string): string =>
{
  // the name ends the tag, so it runs from its length before the closing bracket up to it.
  const close = tag.end - 1;
  return `${note.slice(0, close - tag.name.length)}${name}${note.slice(close)}`;
};

/**
 * Names one thing about a map's weather by writing its note in place: a note naming none gains a tag on a line of its own
 * at the end; a note naming one has the name of the tag the game reads written over, and nothing else; and no name at
 * all takes every such tag out, each cleanly, since with the one the game reads gone it would read another. The note is
 * read back as the game reads it before it is handed on ({@link checkedChange}).
 * @param {string} note The map's note.
 * @param {NamingTag} kind The tag naming it.
 * @param {string | null} name The name, as the game reads it, or null for none.
 * @param {MeantWeather} meant The weather the written note must give.
 * @returns {string} The note, unchanged when the game already reads that name from it.
 */
const withNamed = (note: string, kind: NamingTag, name: string | null, meant: MeantWeather): string =>
{
  const tag = gameTagIn(note, kind.tags);
  const named = tag === null ? null : kind.nameOf(tag);
  if (named === name)
  {
    return note;
  }

  if (name === null)
  {
    return checkedChange(note, withoutTags(note, kind.tags), meant, kind.isAbout);
  }

  if (tag === null)
  {
    return checkedChange(note, withLineAdded(note, kind.lineFor(name)), meant, kind.isAbout);
  }

  return checkedChange(note, withNameWrittenOver(note, tag, name), meant, kind.isAbout);
};

/**
 * Names the look a map shows by writing its note in place, the look named exactly as given, since J-Weather finds it by
 * name, case and all. A note naming none gains a tag on a line of its own at the end; a note naming one has the name of
 * the tag the game reads written over, and nothing else, the tag's own case and spacing kept; and no look at all takes
 * every weather tag out, each cleanly, since with the one the game reads gone it would read another. Every other
 * character of the note stays as it was, whatever the note says of the look's strength or of opting out, and the note is
 * read back as the game reads it before it is handed on, its weather and every other tag in it alike ({@link checkedChange}).
 * @param {string} note The map's note.
 * @param {string | null} preset The look, by name, or null for none.
 * @returns {string} The note, unchanged when the game already reads that look from it.
 */
const withWeatherPreset = (note: string, preset: string | null): string =>
{
  // the look is the only thing the change is about, so the strength and the opt-out must read as they did.
  const meant = { preset, intensity: weatherIntensityOf(note), suppressed: suppressesWeather(note) };
  return withNamed(note, LOOK_TAG, preset, meant);
};

/**
 * Names how hard a map's look comes down by writing its note in place, or takes the strength away so the look holds its
 * middle one. A note naming none gains a tag on a line of its own at the end; a note naming one has the strength of the
 * tag the game reads written over, and nothing else, the tag's own case and spacing kept; and no strength at all takes
 * every strength tag out, each cleanly, since with the one the game reads gone it would read another. Every other
 * character of the note stays as it was, the look and the opt-out included, and the note is read back as the game reads
 * it before it is handed on ({@link checkedChange}).
 * @param {string} note The map's note.
 * @param {string | null} intensity The strength, in small letters, or null for none.
 * @returns {string} The note, unchanged when the game already reads that strength from it, in whatever case.
 */
const withWeatherIntensity = (note: string, intensity: string | null): string =>
{
  // the strength is the only thing the change is about, so the look and the opt-out must read as they did.
  const meant = { preset: weatherPresetOf(note), intensity, suppressed: suppressesWeather(note) };
  return withNamed(note, STRENGTH_TAG, intensity, meant);
};

/**
 * Opts a map out of weather, or back in, by writing its note in place: a map opting out gains the tag on a line of its
 * own at the end of the note, and a map opting back in loses every such tag, each taken out cleanly. Every other
 * character of the note stays as it was, the look and the strength it names included, and the note is read back as the
 * game reads it before it is handed on ({@link checkedChange}).
 * @param {string} note The map's note.
 * @param {boolean} suppressed Whether the map is to have no weather at all.
 * @returns {string} The note, unchanged when the map already opts out, or in, as asked.
 */
const withWeatherSuppressed = (note: string, suppressed: boolean): string =>
{
  if (suppressesWeather(note) === suppressed)
  {
    return note;
  }

  const written = suppressed
    ? withLineAdded(note, NO_WEATHER_LINE)
    : withoutNoWeatherTags(note);
  const meant = { preset: weatherPresetOf(note), intensity: weatherIntensityOf(note), suppressed };
  return checkedChange(note, written, meant, isNoWeatherName);
};

export { readMapWeather, WEATHER_MISREAD, withWeatherIntensity, withWeatherPreset, withWeatherSuppressed };
export type { MapWeather };
