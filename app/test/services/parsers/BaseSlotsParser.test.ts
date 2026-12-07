import { describe, expect, it } from 'vitest';
import { BaseSlotsParser } from '@services/parsers/BaseSlotsParser.ts';

/**
 * `<baseSlots:[FORMULA]>` is how many skill slots an actor starts from, and J-SkillSlots reads it only when the formula
 * holds the characters its pattern accepts. `BaseSlotsParser` owes the Actors board three things. It reads exactly the
 * formula the game would. It says whether a typed formula is one the game can read at all, so the board never writes
 * one the game would silently ignore. And it writes the formula where the old one was, or takes the tag out, leaving
 * every other line alone.
 */
describe('BaseSlotsParser', () =>
{
  /**
   * Rupert's note, as Chef Adventure carries it.
   */
  const RUPERT_NOTE = [ '<defaultAi:wizard>', '<baseSlots:[5 + Math.floor(a.level/10)]>', '<passive:[250]>' ].join('\n');

  describe('read', () =>
  {
    it('reads the formula a note gives', () =>
    {
      // Arrange- nothing beyond Rupert's note.
      const note = RUPERT_NOTE;

      // Act
      const formula = BaseSlotsParser.read(note);

      // Assert
      expect(formula)
        .toBe('5 + Math.floor(a.level/10)');
    });

    it('reads a note without the tag as no formula', () =>
    {
      // Arrange
      const note = '<passive:[250]>';

      // Act
      const formula = BaseSlotsParser.read(note);

      // Assert
      expect(formula)
        .toBe('');
    });
  });

  describe('isValidFormula', () =>
  {
    it('accepts a formula of the characters the game reads', () =>
    {
      // Arrange
      const formula = '5 + Math.floor(a.level/10)';

      // Act
      const valid = BaseSlotsParser.isValidFormula(formula);

      // Assert
      expect(valid)
        .toBe(true);
    });

    it('refuses a formula holding a character the game\'s pattern does not accept', () =>
    {
      // Arrange- a ternary, whose "?" and ":" the pattern has no room for.
      const formula = 'a.level > 50 ? 8 : 5';

      // Act
      const valid = BaseSlotsParser.isValidFormula(formula);

      // Assert
      expect(valid)
        .toBe(false);
    });
  });

  describe('write', () =>
  {
    it('puts the new formula where the old one was, leaving the other lines in order', () =>
    {
      // Arrange
      const note = RUPERT_NOTE;

      // Act
      const written = BaseSlotsParser.write(note, '6');

      // Assert
      expect(written)
        .toBe([ '<defaultAi:wizard>', '<baseSlots:[6]>', '<passive:[250]>' ].join('\n'));
    });

    it('adds the tag at the end of a note that had none', () =>
    {
      // Arrange
      const note = '<passive:[250]>';

      // Act
      const written = BaseSlotsParser.write(note, '5');

      // Assert
      expect(written)
        .toBe([ '<passive:[250]>', '<baseSlots:[5]>' ].join('\n'));
    });

    it('takes the tag out when the formula is emptied', () =>
    {
      // Arrange
      const note = RUPERT_NOTE;

      // Act
      const written = BaseSlotsParser.write(note, '  ');

      // Assert
      expect(written)
        .toBe([ '<defaultAi:wizard>', '<passive:[250]>' ].join('\n'));
    });
  });
});
