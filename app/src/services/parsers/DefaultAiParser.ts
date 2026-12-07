import { NoteNormalizer } from '@services/utils/NoteNormalizer.ts';

/**
 * Reads and writes J-ABS-AllyAI's {@code <defaultAi:PRESET>}, the ally AI an actor or class starts with
 * ({@code J.ABS.EXT.ALLYAI.RegExp.DefaultAi}). The game checks the class first, then the actor, then falls back to
 * "generalist", and ignores any preset it does not know, so reading here uses the plugin's own pattern: a value the
 * game would ignore never reads as chosen.
 */
class DefaultAiParser
{
  /**
   * The plugin's own pattern: exactly these ten presets, and no space after the colon.
   */
  static readonly #RE_PRESET =
    /<defaultAi:(berserker|guardian|vanguard|war-priest|skirmisher|generalist|cleric|artillery|wizard|medic)>/i;

  /**
   * Any line that carries the tag at all, known preset or not, so a write replaces whatever was there.
   */
  static readonly #RE_ANY = /<defaultAi:[^>]*>/i;

  /**
   * Reads the preset a note names.
   * @param {string} note The note of an actor or a class.
   * @returns {string} The preset, lowercase, or an empty string when the note names none the game knows.
   */
  static read(note: string): string
  {
    const match = DefaultAiParser.#RE_PRESET.exec(NoteNormalizer.normalize(note));
    return match === null
      ? ''
      : match[ 1 ].toLowerCase();
  }

  /**
   * Writes the preset into a note, in place of any the note already carries, or takes the tag out.
   * @param {string} note The note.
   * @param {string} preset The preset, exactly as the game spells it, or an empty string to remove the tag.
   * @returns {string} The note.
   */
  static write(note: string, preset: string): string
  {
    const line = preset === ''
      ? null
      : `<defaultAi:${preset}>`;

    return NoteNormalizer.setSingleLine(note, DefaultAiParser.#RE_ANY, line);
  }
}

export { DefaultAiParser };
