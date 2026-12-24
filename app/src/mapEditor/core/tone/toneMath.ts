/**
 * A tone as Tint Screen, Tint Picture and Change Window Color store it: red, green and blue, each added to every pixel
 * from -255 to 255, then gray, from 0 to 255, how far the colours are washed toward gray before the rest is added.
 */
type Tone = readonly [ number, number, number, number ];

/**
 * A tone that changes nothing: what Normal sets, and what a new tint command starts from.
 */
const NO_TONE: Tone = [ 0, 0, 0, 0 ];

/**
 * Reads a colour's hue, saturation and lightness, each from 0 to 1, as the engine's ColorFilter does in its rgbToHsl.
 * @param {number} r The red, from 0 to 1.
 * @param {number} g The green, from 0 to 1.
 * @param {number} b The blue, from 0 to 1.
 * @returns {number[]} The hue, the saturation and the lightness.
 */
const rgbToHsl = (r: number, g: number, b: number): [ number, number, number ] =>
{
  const cmin = Math.min(r, g, b);
  const cmax = Math.max(r, g, b);
  const lightness = (cmin + cmax) / 2;
  const delta = cmax - cmin;

  // a gray, black or white has no hue and no saturation.
  if (delta <= 0)
  {
    return [ 0, 0, lightness ];
  }

  // the hue comes from whichever channel is strongest, red first when two tie, as the shader checks them.
  let hue: number;
  if (r === cmax)
  {
    hue = (((g - b) / delta + 6) % 6) / 6;
  }
  else if (g === cmax)
  {
    hue = ((b - r) / delta + 2) / 6;
  }
  else
  {
    hue = ((r - g) / delta + 4) / 6;
  }

  // the shader guards this division against a lightness of 1, which only pure white has, and white has no colour in it
  // to reach here: with any, the lightness is below 1 and the division safe.
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  return [ hue, saturation, lightness ];
};

/**
 * Turns a hue, saturation and lightness back into a colour, as the engine's ColorFilter does in its hslToRgb: one of
 * six slices of the colour wheel by the hue.
 * @param {number} hue The hue, from 0 to 1.
 * @param {number} saturation The saturation, from 0 to 1.
 * @param {number} lightness The lightness, from 0 to 1.
 * @returns {number[]} The red, the green and the blue, each from 0 to 1.
 */
const hslToRgb = (hue: number, saturation: number, lightness: number): [ number, number, number ] =>
{
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue * 6) % 2) - 1));
  const m = lightness - c / 2;
  const cm = c + m;
  const xm = x + m;

  // the slice is found by the same comparisons, in the same order, as the shader makes them.
  if (hue < 1 / 6)
  {
    return [ cm, xm, m ];
  }

  if (hue < 2 / 6)
  {
    return [ xm, cm, m ];
  }

  if (hue < 3 / 6)
  {
    return [ m, cm, xm ];
  }

  if (hue < 4 / 6)
  {
    return [ m, xm, cm ];
  }

  if (hue < 5 / 6)
  {
    return [ xm, m, cm ];
  }

  return [ cm, m, xm ];
};

/**
 * Keeps a number between 0 and 1, as the shader's clamp does.
 * @param {number} value The number.
 * @returns {number} The number, kept between 0 and 1.
 */
const unit = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Tones one pixel exactly as the engine's ColorFilter tones it with nothing else asked of the filter: no hue turned, no
 * colour blended in, full brightness. The shader works on colours already multiplied by their alpha, so the pixel is
 * multiplied first, washed toward gray by the tone's gray through its saturation, has the tone's red, green and blue
 * added at full strength, and is divided by its alpha again on the way out, as a canvas holds colours. A pixel with no
 * alpha at all stays empty, as the editor's own tone filter leaves it.
 * @param {ArrayLike<number>} source The pixels to read, four numbers from 0 to 255 to a pixel, as a canvas holds them.
 * @param {Uint8ClampedArray} target The pixels to write, laid out the same.
 * @param {number} offset Where the pixel's first number is, in both.
 * @param {Tone} tone The tone.
 */
const tonePixelAt = (source: ArrayLike<number>, target: Uint8ClampedArray, offset: number, tone: Tone): void =>
{
  const alpha = source[offset + 3] / 255;
  if (alpha === 0)
  {
    target.fill(0, offset, offset + 4);
    return;
  }

  // washed toward gray as the shader does it: on the colour multiplied by its alpha.
  const [ hue, saturation, lightness ] = rgbToHsl(source[offset] / 255 * alpha, source[offset + 1] / 255 * alpha, source[offset + 2] / 255 * alpha);
  const washed = hslToRgb(hue, saturation * (1 - tone[3] / 255), lightness);

  // the tone's red, green and blue added to the colour as it stands before its alpha, then multiplied back in, and the
  // colour divided by its alpha again for the canvas.
  washed.forEach((channel, index) =>
  {
    const toned = unit((channel / alpha + tone[index] / 255) * alpha);
    target[offset + index] = Math.round(toned / alpha * 255);
  });
  target[offset + 3] = source[offset + 3];
};

/**
 * Tones every pixel of a picture as the engine would draw it under the tone (see {@link tonePixelAt}).
 * @param {ArrayLike<number>} source The picture's pixels, four numbers from 0 to 255 to a pixel, as a canvas holds them.
 * @param {Tone} tone The tone.
 * @param {Uint8ClampedArray} target Where the toned pixels go, the same length as the source; it may be a canvas's own.
 */
const toneImage = (source: ArrayLike<number>, tone: Tone, target: Uint8ClampedArray): void =>
{
  for (let offset = 0; offset < source.length; offset += 4)
  {
    tonePixelAt(source, target, offset, tone);
  }
};

/**
 * Tones a single pixel (see {@link tonePixelAt}).
 * @param {readonly number[]} pixel The red, green, blue and alpha, each from 0 to 255.
 * @param {Tone} tone The tone.
 * @returns {number[]} The pixel as the engine draws it under the tone.
 */
const tonePixel = (pixel: readonly [ number, number, number, number ], tone: Tone): number[] =>
{
  const target = new Uint8ClampedArray(4);
  tonePixelAt(pixel, target, 0, tone);
  return [ ...target ];
};

export { NO_TONE, toneImage, tonePixel };
export type { Tone };
