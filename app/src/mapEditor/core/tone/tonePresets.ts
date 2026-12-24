import type { JsonValue } from '../model/json.ts';
import type { Tone } from './toneMath.ts';

/**
 * One of the tones a tint dialog offers as a button: what the button says, and the tone it sets.
 */
type TonePreset = {
  readonly name: string;
  readonly tone: Tone;
};

/**
 * The five buttons MZ's own tint dialogs offer, in the order MZ shows them, under the names MZ gives them.
 */
const TONE_PRESETS: readonly TonePreset[] = [
  { name: 'Normal', tone: [ 0, 0, 0, 0 ] },
  { name: 'Dark', tone: [ -68, -68, -68, 0 ] },
  { name: 'Sepia', tone: [ 34, -34, -68, 170 ] },
  { name: 'Sunset', tone: [ 68, -34, -34, 0 ] },
  { name: 'Night', tone: [ -68, -68, 0, 68 ] },
];

/**
 * How far each of a tone's four numbers may go: red, green and blue from -255 to 255, gray from 0 to 255.
 */
const TONE_CHANNELS: readonly { readonly name: string; readonly min: number; readonly max: number }[] = [
  { name: 'Red', min: -255, max: 255 },
  { name: 'Green', min: -255, max: 255 },
  { name: 'Blue', min: -255, max: 255 },
  { name: 'Gray', min: 0, max: 255 },
];

/**
 * Names the button a tone matches, so the dialog can show it as the one picked.
 * @param {Tone} tone The tone.
 * @returns {string} The button's name, or an empty string when the tone is one of the author's own.
 */
const presetNamed = (tone: Tone): string =>
{
  const preset = TONE_PRESETS.find(each => each.tone.every((channel, index) => channel === tone[index]));
  return preset === undefined
    ? ''
    : preset.name;
};

/**
 * Reads a command's tone as the form holds it: its four numbers, or the field's default before the command has one.
 * @param {JsonValue | undefined} value The value the form holds.
 * @param {Tone} fallback The field's default.
 * @returns {Tone} The tone.
 */
const readTone = (value: JsonValue | undefined, fallback: Tone): Tone =>
{
  return Array.isArray(value)
    ? value as unknown as Tone
    : fallback;
};

/**
 * Sets one of a tone's numbers, leaving the other three as they were: rounded to a whole number, as MZ stores them, and
 * kept within how far that number may go.
 * @param {Tone} tone The tone.
 * @param {number} channel Which number: 0 red, 1 green, 2 blue, 3 gray.
 * @param {number} value The new number.
 * @returns {Tone} The tone with that number set.
 */
const withChannel = (tone: Tone, channel: number, value: number): Tone =>
{
  const { min, max } = TONE_CHANNELS[channel];
  const kept = Math.min(max, Math.max(min, Math.round(value)));
  return tone.map((each, index) => (index === channel ? kept : each)) as unknown as Tone;
};

export { presetNamed, readTone, TONE_CHANNELS, TONE_PRESETS, withChannel };
export type { TonePreset };
