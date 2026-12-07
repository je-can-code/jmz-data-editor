import { describe, expect, it } from 'vitest';
import { DefaultAiParser } from '@services/parsers/DefaultAiParser.ts';

/**
 * `<defaultAi:PRESET>` decides how an ally fights from the moment it joins, and J-ABS-AllyAI reads only the ten presets
 * it knows, spelled exactly its way, with no space after the colon. `DefaultAiParser` owes the Actors board three
 * things. It reads only what the game reads, so a misspelled preset never shows as chosen while the game quietly falls
 * back to "generalist". It writes the preset where the old one was, so a change never moves the line. And taking the
 * tag out leaves every other line of the note alone.
 */
describe('DefaultAiParser', () =>
{
  /**
   * Jerald's note, as Chef Adventure carries it.
   */
  const JERALD_NOTE = [ '<defaultAi:vanguard>', '<baseSlots:[5 + Math.floor(a.level/10)]>', '<sight:5>' ].join('\n');

  describe('read', () =>
  {
    it('reads the preset a note names', () =>
    {
      // Arrange- nothing beyond Jerald's note.
      const note = JERALD_NOTE;

      // Act
      const preset = DefaultAiParser.read(note);

      // Assert
      expect(preset)
        .toBe('vanguard');
    });

    it('reads the one preset with a hyphen in it', () =>
    {
      // Arrange
      const note = '<defaultAi:war-priest>';

      // Act
      const preset = DefaultAiParser.read(note);

      // Assert
      expect(preset)
        .toBe('war-priest');
    });

    it('reads a preset the game does not know as none, since the game ignores it too', () =>
    {
      // Arrange- the near miss of "war-priest" without its hyphen.
      const note = '<defaultAi:warpriest>';

      // Act
      const preset = DefaultAiParser.read(note);

      // Assert
      expect(preset)
        .toBe('');
    });

    it('reads a note without the tag as none', () =>
    {
      // Arrange
      const note = '<sight:5>';

      // Act
      const preset = DefaultAiParser.read(note);

      // Assert
      expect(preset)
        .toBe('');
    });
  });

  describe('write', () =>
  {
    it('puts the new preset where the old one was, leaving the other lines in order', () =>
    {
      // Arrange
      const note = JERALD_NOTE;

      // Act
      const written = DefaultAiParser.write(note, 'war-priest');

      // Assert
      expect(written)
        .toBe([ '<defaultAi:war-priest>', '<baseSlots:[5 + Math.floor(a.level/10)]>', '<sight:5>' ].join('\n'));
    });

    it('replaces a preset the game did not know, rather than adding a second tag', () =>
    {
      // Arrange
      const note = [ '<defaultAi:warpriest>', '<sight:5>' ].join('\n');

      // Act
      const written = DefaultAiParser.write(note, 'wizard');

      // Assert
      expect(written)
        .toBe([ '<defaultAi:wizard>', '<sight:5>' ].join('\n'));
    });

    it('takes the tag out when given no preset', () =>
    {
      // Arrange
      const note = JERALD_NOTE;

      // Act
      const written = DefaultAiParser.write(note, '');

      // Assert
      expect(written)
        .toBe([ '<baseSlots:[5 + Math.floor(a.level/10)]>', '<sight:5>' ].join('\n'));
    });
  });
});
