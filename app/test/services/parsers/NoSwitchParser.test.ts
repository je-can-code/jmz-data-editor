import { describe, expect, it } from 'vitest';
import { NoSwitchParser } from '@services/parsers/NoSwitchParser.ts';

/**
 * `<noSwitch>` keeps the party rotate from ever making an actor the leader: the Actors board's "Can lead the party"
 * switch, turned off. `NoSwitchParser` owes the board two things. It reads the bare flag wherever it sits in the note.
 * And it sets the flag once or takes every copy of it out, leaving every other line alone, so turning the switch off
 * and on again puts the note back as it was.
 */
describe('NoSwitchParser', () =>
{
  describe('read', () =>
  {
    it('reads a note carrying the flag as locked', () =>
    {
      // Arrange
      const note = [ '<sight:5>', '<noSwitch>' ].join('\n');

      // Act
      const locked = NoSwitchParser.read(note);

      // Assert
      expect(locked)
        .toBe(true);
    });

    it('reads a note without the flag as free to lead', () =>
    {
      // Arrange- the near miss of a tag that only starts the same way.
      const note = '<noSwitchy>';

      // Act
      const locked = NoSwitchParser.read(note);

      // Assert
      expect(locked)
        .toBe(false);
    });
  });

  describe('write', () =>
  {
    it('adds the flag to a note that lacks it', () =>
    {
      // Arrange
      const note = '<sight:5>';

      // Act
      const written = NoSwitchParser.write(note, true);

      // Assert
      expect(written)
        .toBe([ '<sight:5>', '<noSwitch>' ].join('\n'));
    });

    it('takes the flag out, and turning it back off and on restores the note', () =>
    {
      // Arrange
      const note = [ '<sight:5>', '<noSwitch>' ].join('\n');

      // Act
      const freed = NoSwitchParser.write(note, false);
      const relocked = NoSwitchParser.write(freed, true);

      // Assert
      expect(freed)
        .toBe('<sight:5>');
      expect(relocked)
        .toBe(note);
    });
  });
});
