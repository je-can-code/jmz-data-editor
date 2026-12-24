import { describe, expect, it } from 'vitest';
import { presetNamed, readTone, TONE_CHANNELS, TONE_PRESETS, withChannel } from '../../../../src/mapEditor/core/tone/tonePresets.ts';

/*
 * The tone editor offers MZ's five tint buttons by MZ's own names, in MZ's order, and shows which one the tone in the
 * command matches, so an author can tell Night from a tone a step away from it. A command holds its tone as four
 * numbers, and one not yet set reads as the field's default. Setting one number leaves the other three as they were,
 * rounds it to a whole number as MZ stores them, and keeps it within how far that number may go: red, green and blue
 * from -255 to 255, gray from 0 to 255.
 */
describe('tonePresets', () =>
{
  describe('TONE_PRESETS', () =>
  {
    it('offers MZ\'s five buttons, in MZ\'s order', () =>
    {
      // Arrange: the buttons as offered.

      // Act.
      const offered = TONE_PRESETS.map(preset => [ preset.name, [ ...preset.tone ] ]);

      // Assert.
      expect(offered)
        .toStrictEqual([
          [ 'Normal', [ 0, 0, 0, 0 ] ],
          [ 'Dark', [ -68, -68, -68, 0 ] ],
          [ 'Sepia', [ 34, -34, -68, 170 ] ],
          [ 'Sunset', [ 68, -34, -34, 0 ] ],
          [ 'Night', [ -68, -68, 0, 68 ] ],
        ]);
    });
  });

  describe('presetNamed', () =>
  {
    it('names the button each of MZ\'s tones matches', () =>
    {
      // Arrange: each button's tone, as a command holds it.
      const tones = TONE_PRESETS.map(preset => [ ...preset.tone ] as const);

      // Act.
      const names = tones.map(tone => presetNamed(tone));

      // Assert.
      expect(names)
        .toStrictEqual([ 'Normal', 'Dark', 'Sepia', 'Sunset', 'Night' ]);
    });

    it('names no button for a tone one step from one of them, in any of its four numbers', () =>
    {
      // Arrange: Night, with each number in turn one step off.
      const nearNight = [
        [ -67, -68, 0, 68 ],
        [ -68, -67, 0, 68 ],
        [ -68, -68, 1, 68 ],
        [ -68, -68, 0, 67 ],
      ] as const;

      // Act.
      const names = nearNight.map(tone => presetNamed(tone));

      // Assert.
      expect(names)
        .toStrictEqual([ '', '', '', '' ]);
    });
  });

  describe('readTone', () =>
  {
    it('reads the four numbers a command holds, or the field\'s default before it holds any', () =>
    {
      // Arrange: a command holding Sepia, and one holding nothing yet.
      const fallback = [ 0, 0, 0, 0 ] as const;

      // Act.
      const read = [ readTone([ 34, -34, -68, 170 ], fallback), readTone(undefined, fallback) ];

      // Assert.
      expect(read)
        .toStrictEqual([ [ 34, -34, -68, 170 ], [ 0, 0, 0, 0 ] ]);
    });
  });

  describe('withChannel', () =>
  {
    it('sets the one number asked for, leaving the other three as they were', () =>
    {
      // Arrange: Sepia.
      const sepia = [ 34, -34, -68, 170 ] as const;

      // Act: each number in turn set to 10.
      const set = [ 0, 1, 2, 3 ].map(channel => withChannel(sepia, channel, 10));

      // Assert.
      expect(set)
        .toStrictEqual([
          [ 10, -34, -68, 170 ],
          [ 34, 10, -68, 170 ],
          [ 34, -34, 10, 170 ],
          [ 34, -34, -68, 10 ],
        ]);
    });

    it('rounds a number to a whole one, as MZ stores them', () =>
    {
      // Arrange.
      const tone = [ 0, 0, 0, 0 ] as const;

      // Act.
      const set = [ withChannel(tone, 0, 12.4), withChannel(tone, 0, 12.6) ];

      // Assert.
      expect(set)
        .toStrictEqual([ [ 12, 0, 0, 0 ], [ 13, 0, 0, 0 ] ]);
    });

    it('keeps red, green and blue within -255 and 255, and gray within 0 and 255', () =>
    {
      // Arrange.
      const tone = [ 0, 0, 0, 0 ] as const;

      // Act: red past each end, then gray past each end.
      const set = [ withChannel(tone, 0, 300), withChannel(tone, 0, -300), withChannel(tone, 3, 300), withChannel(tone, 3, -5) ];

      // Assert.
      expect([ set, TONE_CHANNELS.map(channel => channel.name) ])
        .toStrictEqual([
          [ [ 255, 0, 0, 0 ], [ -255, 0, 0, 0 ], [ 0, 0, 0, 255 ], [ 0, 0, 0, 0 ] ],
          [ 'Red', 'Green', 'Blue', 'Gray' ],
        ]);
    });
  });
});
