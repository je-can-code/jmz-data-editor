import { NoteNormalizer } from '@services/utils/NoteNormalizer.ts';

/**
 * Reads and writes J-ABS's {@code <noSwitch>}, which keeps the party rotate from ever making this actor the leader
 * ({@code J.ABS.RegExp.ConfigNoSwitch}). It is a bare flag: there or not. The game reads it from every note the actor
 * carries, gear and states included, so this reads and writes only the actor's own.
 */
class NoSwitchParser
{
  /**
   * The flag, on a line of its own.
   */
  static readonly #RE_TAG = /<noSwitch>/i;

  /**
   * Determines whether a note carries the flag.
   * @param {string} note The note.
   * @returns {boolean} True when the party can't switch to the actor as its leader.
   */
  static read(note: string): boolean
  {
    return NoSwitchParser.#RE_TAG.test(NoteNormalizer.normalize(note));
  }

  /**
   * Sets the flag in a note, or takes it out.
   * @param {string} note The note.
   * @param {boolean} locked True to keep the party from switching to the actor as its leader.
   * @returns {string} The note.
   */
  static write(note: string, locked: boolean): string
  {
    const line = locked
      ? '<noSwitch>'
      : null;

    return NoteNormalizer.setSingleLine(note, NoSwitchParser.#RE_TAG, line);
  }
}

export { NoSwitchParser };
