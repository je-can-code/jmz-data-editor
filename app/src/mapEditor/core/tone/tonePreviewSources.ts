import type { MapCell } from '../renderer/camera.ts';
import type { CellRect } from '../renderer/MapRenderer.ts';

/**
 * How much of the map a tone's preview shows around the event, in tiles: wide enough to read the tint on grass, water
 * and walls at once, small enough to draw again on every move of a slider.
 */
const TONE_PREVIEW_CELLS = { width: 9, height: 5 } as const;

/**
 * How big one of the preview's tiles is drawn, in canvas pixels: two thirds of the game's own, so the whole preview
 * fits beside the sliders.
 */
const TONE_PREVIEW_CELL = 32;

/**
 * The preview's size in canvas pixels, which the sample pictures are drawn at too.
 */
const TONE_PREVIEW_SIZE = {
  width: TONE_PREVIEW_CELLS.width * TONE_PREVIEW_CELL,
  height: TONE_PREVIEW_CELLS.height * TONE_PREVIEW_CELL,
} as const;

/**
 * Finds the part of the map a tone's preview shows: the event's tile in the middle, slid along to stay on the map near
 * its edges, and cut to the map where the map is smaller than the preview.
 * @param {MapCell} cell The event's tile.
 * @param {{ width: number, height: number }} map The map's size, in tiles.
 * @returns {CellRect} The tiles shown.
 */
const previewArea = (cell: MapCell, map: { readonly width: number; readonly height: number }): CellRect =>
{
  const width = Math.min(TONE_PREVIEW_CELLS.width, map.width);
  const height = Math.min(TONE_PREVIEW_CELLS.height, map.height);
  const x = Math.min(Math.max(0, cell.x - Math.floor(width / 2)), map.width - width);
  const y = Math.min(Math.max(0, cell.y - Math.floor(height / 2)), map.height - height);
  return { x, y, width, height };
};

/**
 * One shape of a sample picture: a colour, and the test of whether a pixel is inside it, given as fractions of the
 * picture's width and height.
 */
type SampleShape = {
  readonly colour: readonly [ number, number, number ];
  readonly holds: (x: number, y: number) => boolean;
};

/**
 * The sample scene's shapes, drawn in order, each over the ones before: a sun, green hills, a red house under a brown
 * roof with a blue door, and a sandy path. Each colour is strong, so every slider and the gray show at once.
 */
const SAMPLE_SHAPES: readonly SampleShape[] = [
  { colour: [ 255, 214, 74 ], holds: (x, y) => (x - 0.8) ** 2 + ((y - 0.22) * 0.55) ** 2 < 0.07 ** 2 },
  { colour: [ 76, 168, 72 ], holds: (x, y) => y > 0.58 + 0.06 * Math.sin(x * 9) },
  { colour: [ 44, 120, 52 ], holds: (x, y) => y > 0.8 + 0.04 * Math.sin(x * 13 + 1) },
  { colour: [ 196, 58, 48 ], holds: (x, y) => x > 0.18 && x < 0.38 && y > 0.46 && y < 0.74 },
  { colour: [ 122, 72, 40 ], holds: (x, y) => y > 0.3 && y <= 0.46 && Math.abs(x - 0.28) < (y - 0.3) * 0.9 },
  { colour: [ 52, 92, 196 ], holds: (x, y) => x > 0.26 && x < 0.31 && y > 0.6 && y < 0.74 },
  { colour: [ 214, 184, 122 ], holds: (x, y) => y >= 0.74 && Math.abs(x - (0.28 + (y - 0.74) * 0.9)) < 0.03 + (y - 0.74) * 0.2 },
];

/**
 * Paints a sample scene to tone where there is no map to show, such as in a common event: a sky running from deep blue
 * at the top to pale near the hills, then {@link SAMPLE_SHAPES}. It is drawn here rather than taken from the game's or
 * RPG Maker's own pictures, and every pixel is opaque, as the game's screen is.
 * @param {number} width The picture's width, in pixels.
 * @param {number} height The picture's height, in pixels.
 * @returns {Uint8ClampedArray} Its pixels, four numbers to a pixel, as a canvas holds them.
 */
const samplePicture = (width: number, height: number): Uint8ClampedArray =>
{
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++)
  {
    for (let column = 0; column < width; column++)
    {
      const x = (column + 0.5) / width;
      const y = (row + 0.5) / height;

      // the sky first, then whichever shape drawn last holds the pixel.
      const sky: readonly [ number, number, number ] = [ 96 + 120 * y, 156 + 80 * y, 255 ];
      const shape = SAMPLE_SHAPES.findLast(each => each.holds(x, y));
      const colour = shape === undefined ? sky : shape.colour;
      const offset = (row * width + column) * 4;
      pixels.set([ colour[0], colour[1], colour[2], 255 ], offset);
    }
  }

  return pixels;
};

/**
 * Paints the back of a sample window to tone for a window colour: a deep blue running darker toward the bottom, as a
 * window's back usually does, opaque. A window's colour tones its back alone, so its frame and words are drawn over
 * the toned back, untoned.
 * @param {number} width The picture's width, in pixels.
 * @param {number} height The picture's height, in pixels.
 * @returns {Uint8ClampedArray} Its pixels, four numbers to a pixel, as a canvas holds them.
 */
const sampleWindow = (width: number, height: number): Uint8ClampedArray =>
{
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++)
  {
    const y = (row + 0.5) / height;
    const colour = [ 64 - 40 * y, 96 - 60 * y, 168 - 80 * y, 255 ];
    for (let column = 0; column < width; column++)
    {
      pixels.set(colour, (row * width + column) * 4);
    }
  }

  return pixels;
};

export { previewArea, samplePicture, sampleWindow, TONE_PREVIEW_CELL, TONE_PREVIEW_CELLS, TONE_PREVIEW_SIZE };
