import { describe, expect, it } from 'vitest';
import { NO_TONE, toneImage, tonePixel } from '../../../../src/mapEditor/core/tone/toneMath.ts';

/*
 * A tone's preview has to show what the game will show, or an author tunes a night by a picture that lies. So the
 * editor tones pixels with the engine's own math, ported from MZ's ColorFilter as Tint Screen, Tint Picture and a
 * window's colour use it: the colour is washed toward gray through its saturation by the tone's gray, then has the
 * tone's red, green and blue added, all on the colour multiplied by its alpha, as the shader samples it. A pixel with
 * no alpha stays empty.
 *
 * Normal changes nothing anywhere on the colour wheel. A full gray turns pure red to the gray of its lightness, half way
 * between black and white. Red, green and blue add and are kept between black and full. A see-through pixel is toned
 * as the shader tones it: its gray washed at its own lightness, and the tone added at its own opacity. Every pixel of a
 * picture is toned.
 */
describe('toneMath', () =>
{
  /**
   * One colour from each sixth of the colour wheel, red through to magenta, then a gray, white and black, all opaque.
   */
  const WHEEL = [
    [ 200, 80, 40, 255 ],
    [ 150, 200, 30, 255 ],
    [ 40, 220, 90, 255 ],
    [ 30, 120, 210, 255 ],
    [ 140, 40, 220, 255 ],
    [ 230, 30, 140, 255 ],
    [ 128, 128, 128, 255 ],
    [ 255, 255, 255, 255 ],
    [ 0, 0, 0, 255 ],
  ] as const;

  describe('tonePixel', () =>
  {
    it('leaves every colour on the wheel as it is under Normal', () =>
    {
      // Arrange: the wheel's colours, and a tone that changes nothing.

      // Act.
      const toned = WHEEL.map(pixel => tonePixel(pixel, NO_TONE));

      // Assert.
      expect(toned)
        .toStrictEqual(WHEEL.map(pixel => [ ...pixel ]));
    });

    it('washes every colour on the wheel part of the way toward its gray, and leaves grays, white and black alone', () =>
    {
      // Arrange: two thirds of the way to gray.

      // Act.
      const toned = WHEEL.map(pixel => tonePixel(pixel, [ 0, 0, 0, 170 ]));

      // Assert.
      expect(toned)
        .toStrictEqual([
          [ 147, 107, 93, 255 ],
          [ 127, 143, 87, 255 ],
          [ 100, 160, 117, 255 ],
          [ 90, 120, 150, 255 ],
          [ 133, 100, 160, 255 ],
          [ 163, 97, 133, 255 ],
          [ 128, 128, 128, 255 ],
          [ 255, 255, 255, 255 ],
          [ 0, 0, 0, 255 ],
        ]);
    });

    it('turns pure red to the gray of its lightness under a full gray, and two thirds of the way there under 170', () =>
    {
      // Arrange: pure red.
      const red = [ 255, 0, 0, 255 ] as const;

      // Act.
      const toned = [ tonePixel(red, [ 0, 0, 0, 255 ]), tonePixel(red, [ 0, 0, 0, 170 ]) ];

      // Assert.
      expect(toned)
        .toStrictEqual([ [ 128, 128, 128, 255 ], [ 170, 85, 85, 255 ] ]);
    });

    it('adds red, green and blue, taking some away, and keeps each between black and full', () =>
    {
      // Arrange: a blue-gray, toned within bounds, then past both ends.
      const pixel = [ 100, 150, 200, 255 ] as const;

      // Act.
      const toned = [ tonePixel(pixel, [ 50, -60, 100, 0 ]), tonePixel(pixel, [ 200, -200, 0, 0 ]) ];

      // Assert: the first's blue reaches full; the second's red is kept at full and its green at none.
      expect(toned)
        .toStrictEqual([ [ 150, 90, 255, 255 ], [ 255, 0, 200, 255 ] ]);
    });

    it('tones a see-through pixel as the shader does, on its colour multiplied by its alpha, keeping the alpha', () =>
    {
      // Arrange: half see-through red washed fully gray, half see-through black with full red added, and a half
      // see-through blue-gray under Night.

      // Act.
      const toned = [
        tonePixel([ 255, 0, 0, 128 ], [ 0, 0, 0, 255 ]),
        tonePixel([ 0, 0, 0, 128 ], [ 255, 0, 0, 0 ]),
        tonePixel([ 100, 150, 200, 128 ], [ -68, -68, 0, 68 ]),
      ];

      // Assert.
      expect(toned)
        .toStrictEqual([ [ 128, 128, 128, 128 ], [ 255, 0, 0, 128 ], [ 45, 82, 187, 128 ] ]);
    });

    it('leaves a pixel with no alpha empty, whatever the tone adds', () =>
    {
      // Arrange: a gray with no alpha, under a tone adding full red, green and blue.

      // Act.
      const toned = tonePixel([ 90, 90, 90, 0 ], [ 255, 255, 255, 0 ]);

      // Assert.
      expect(toned)
        .toStrictEqual([ 0, 0, 0, 0 ]);
    });
  });

  describe('toneImage', () =>
  {
    it('tones every pixel of a picture into the pixels given', () =>
    {
      // Arrange: a red pixel then a blue one, and room for the toned picture.
      const source = new Uint8ClampedArray([ 255, 0, 0, 255, 0, 0, 255, 255 ]);
      const target = new Uint8ClampedArray(8);

      // Act: washed fully gray.
      toneImage(source, [ 0, 0, 0, 255 ], target);

      // Assert: each the gray of its lightness, the source untouched.
      expect([ [ ...target ], [ ...source ] ])
        .toStrictEqual([ [ 128, 128, 128, 255, 128, 128, 128, 255 ], [ 255, 0, 0, 255, 0, 0, 255, 255 ] ]);
    });
  });
});
