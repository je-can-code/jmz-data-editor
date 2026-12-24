import { describe, expect, it } from 'vitest';
import {
  previewArea,
  samplePicture,
  sampleWindow,
  TONE_PREVIEW_SIZE,
} from '../../../../src/mapEditor/core/tone/tonePreviewSources.ts';

/*
 * A tone's preview tints what the tone will fall on. In an event's window that is the event's own map, nine tiles by
 * five with the event's tile in the middle, slid along to stay on the map near its edges, and cut to the map where the
 * map is smaller. Where there is no map, such as in a common event, it is a sample scene painted here, never one of the
 * game's or RPG Maker's own pictures; its colours are strong, so every slider shows at once. A window's colour tints the
 * back of a sample window. Both samples are opaque, as the game's screen is, and fill the preview.
 */
describe('tonePreviewSources', () =>
{
  /**
   * Reads one pixel of a picture as wide as the preview.
   * @param {Uint8ClampedArray} pixels The picture.
   * @param {number} x The pixel's column.
   * @param {number} y The pixel's row.
   * @returns {number[]} Its red, green, blue and alpha.
   */
  const pixelAt = (pixels: Uint8ClampedArray, x: number, y: number): number[] =>
  {
    const offset = (y * TONE_PREVIEW_SIZE.width + x) * 4;
    return [ ...pixels.slice(offset, offset + 4) ];
  };

  describe('previewArea', () =>
  {
    it('shows nine tiles by five with the event\'s tile in the middle, well inside the map', () =>
    {
      // Arrange: an event on 20, 20 of a 50 by 40 map.

      // Act.
      const area = previewArea({ x: 20, y: 20 }, { width: 50, height: 40 });

      // Assert.
      expect(area)
        .toStrictEqual({ x: 16, y: 18, width: 9, height: 5 });
    });

    it('slides along to stay on the map at its top left and its bottom right', () =>
    {
      // Arrange: an event near the top left corner, and one on the bottom right corner.

      // Act.
      const areas = [ previewArea({ x: 1, y: 0 }, { width: 50, height: 40 }), previewArea({ x: 49, y: 39 }, { width: 50, height: 40 }) ];

      // Assert.
      expect(areas)
        .toStrictEqual([ { x: 0, y: 0, width: 9, height: 5 }, { x: 41, y: 35, width: 9, height: 5 } ]);
    });

    it('shows the whole of a map smaller than the preview', () =>
    {
      // Arrange: an event on a 6 by 3 map.

      // Act.
      const area = previewArea({ x: 2, y: 1 }, { width: 6, height: 3 });

      // Assert.
      expect(area)
        .toStrictEqual({ x: 0, y: 0, width: 6, height: 3 });
    });
  });

  describe('samplePicture', () =>
  {
    it('paints a sky, a sun, hills and a house under a roof with a door, every pixel opaque, filling the preview', () =>
    {
      // Arrange: the preview's size.
      const { width, height } = TONE_PREVIEW_SIZE;

      // Act.
      const pixels = samplePicture(width, height);

      // Assert: the sky's top left, the sun, the hills, the house, its roof and its door; then every alpha.
      const alphas = new Set(pixels.filter((_, index) => index % 4 === 3));
      expect([ pixels.length, pixelAt(pixels, 0, 0), pixelAt(pixels, 230, 35), pixelAt(pixels, 200, 120), pixelAt(pixels, 70, 100), pixelAt(pixels, 80, 66), pixelAt(pixels, 81, 110), [ ...alphas ] ])
        .toStrictEqual([
          288 * 160 * 4,
          [ 96, 156, 255, 255 ],
          [ 255, 214, 74, 255 ],
          [ 76, 168, 72, 255 ],
          [ 196, 58, 48, 255 ],
          [ 122, 72, 40, 255 ],
          [ 52, 92, 196, 255 ],
          [ 255 ],
        ]);
    });
  });

  describe('sampleWindow', () =>
  {
    it('paints a window\'s back, a deep blue running darker toward the bottom, opaque, filling the preview', () =>
    {
      // Arrange: the preview's size.
      const { width, height } = TONE_PREVIEW_SIZE;

      // Act.
      const pixels = sampleWindow(width, height);

      // Assert: the top row, then the bottom row, alike across.
      expect([ pixels.length, pixelAt(pixels, 5, 0), pixelAt(pixels, 280, 0), pixelAt(pixels, 5, 159) ])
        .toStrictEqual([ 288 * 160 * 4, [ 64, 96, 168, 255 ], [ 64, 96, 168, 255 ], [ 24, 36, 88, 255 ] ]);
    });
  });
});
