import { NoteNormalizer } from '@services/utils/NoteNormalizer.ts';

/**
 * Reads and writes J-SkillSlots' {@code <baseSlots:[FORMULA]>}, the number of skill slots an actor or class starts
 * from ({@code J.SKS.RegExp.BaseSlots}). The game adds the actor's formula and its class's together, and falls back to
 * the plugin's default when neither carries one. The formula is evaluated with {@code a} as the actor, so
 * {@code 5 + Math.floor(a.level/10)} grows a slot every ten levels.
 */
class BaseSlotsParser
{
  /**
   * The plugin's own pattern for the tag, and so the characters a formula may hold.
   */
  static readonly #RE_TAG = /<baseSlots:\[([+\-*/ ().\w]+)]>/i;

  /**
   * Any line carrying the tag at all, whatever its formula, so a write replaces whatever was there.
   */
  static readonly #RE_ANY = /<baseSlots:\[[^\]]*]>/i;

  /**
   * The characters the plugin's pattern accepts in a formula.
   */
  static readonly #RE_FORMULA = /^[+\-*/ ().\w]+$/;

  /**
   * Reads the formula a note gives.
   * @param {string} note The note of an actor or a class.
   * @returns {string} The formula, or an empty string when the note gives none the game can read.
   */
  static read(note: string): string
  {
    const match = BaseSlotsParser.#RE_TAG.exec(NoteNormalizer.normalize(note));
    return match === null
      ? ''
      : match[ 1 ];
  }

  /**
   * Determines whether the game can read a formula: it holds only the characters the plugin's pattern accepts. A
   * formula it cannot read would be ignored in game, so the board never writes one.
   * @param {string} formula The formula as typed.
   * @returns {boolean} True when the game can read it.
   */
  static isValidFormula(formula: string): boolean
  {
    return BaseSlotsParser.#RE_FORMULA.test(formula);
  }

  /**
   * Writes a formula into a note, in place of any the note already carries, or takes the tag out.
   * @param {string} note The note.
   * @param {string} formula The formula, already checked with {@link isValidFormula}, or an empty string to remove
   * the tag.
   * @returns {string} The note.
   */
  static write(note: string, formula: string): string
  {
    const trimmed = formula.trim();
    const line = trimmed === ''
      ? null
      : `<baseSlots:[${trimmed}]>`;

    return NoteNormalizer.setSingleLine(note, BaseSlotsParser.#RE_ANY, line);
  }
}

export { BaseSlotsParser };
