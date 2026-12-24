/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BUILT_IN_ENTRIES } from '../../../../src/mapEditor/core/commands/builtin/builtInCommands.ts';
import type { CommandCatalogEntry, CommandField } from '../../../../src/mapEditor/core/commands/catalogTypes.ts';
import type { JsonValue } from '../../../../src/mapEditor/core/model/json.ts';
import type { SoundPlayer } from '../../../../src/mapEditor/views/commandList/commandListResources.ts';
import { FieldControl } from '../../../../src/mapEditor/views/commandList/FieldControl.tsx';
import { createWindowTelling, WindowTellingContext } from '../../../../src/mapEditor/views/windowTelling.ts';

/*
 * A tone is edited the way MZ's tint dialogs edit one: MZ's five buttons, each writing its tone at once and showing as
 * picked while the command holds exactly that tone; a slider and a number for each channel, a number kept within its
 * channel's bounds and the other three left as they were; and a slider's move written once, as it lands, so a drag is
 * one step in the history. A window's colour has no gray: it offers red, green and blue alone, with no buttons, and
 * never changes its fourth number. The preview shows the tone as the game draws it; on a list on no map, such as a
 * common event's, it tints the sample scene, toned by the engine's own math.
 */
describe('ToneControl', () =>
{
  afterEach(() =>
  {
    vi.restoreAllMocks();
  });

  /**
   * Tint Screen's tone field.
   */
  const TINT: CommandField = { key: 'tone', label: 'Tone', param: [ 0 ], kind: 'color', min: -255, max: 255, default: [ 0, 0, 0, 0 ] };

  /**
   * Change Window Color's colour field, which has no gray.
   */
  const WINDOW: CommandField = { ...TINT, label: 'Color', noGray: true };

  /**
   * Draws a tone's field as a generated form does, and records what it writes.
   * @param {CommandField} field The field.
   * @param {JsonValue} value The tone the command holds.
   * @returns {{ onChange: ReturnType<typeof vi.fn>, rerender: (value: JsonValue) => void }} What it wrote, and a way to
   * hand it another tone.
   */
  const renderTone = (field: CommandField, value: JsonValue) =>
  {
    const onChange = vi.fn<(value: JsonValue) => void>();
    const draw = (shown: JsonValue) => (
      <WindowTellingContext.Provider value={createWindowTelling()}>
        <FieldControl field={field} value={shown} onChange={onChange} names={null} api={null} playSound={vi.fn<SoundPlayer>()}/>
      </WindowTellingContext.Provider>
    );
    const { rerender } = render(draw(value));
    return { onChange, rerender: (next: JsonValue) => rerender(draw(next)) };
  };

  /**
   * Stands in for the preview's canvas, which jsdom cannot draw on, keeping every picture put on it.
   * @returns {ImageData[]} The pictures put, first put first.
   */
  const watchPreview = (): ImageData[] =>
  {
    const puts: ImageData[] = [];
    const context = {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (image: ImageData) => puts.push(image),
      strokeRect: () => undefined,
      fillRect: () => undefined,
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as unknown as HTMLCanvasElement['getContext']);
    return puts;
  };

  /**
   * Waits for the frame the preview draws on.
   * @returns {Promise<void>} Settles once a frame has passed.
   */
  const nextFrame = (): Promise<void> => act(() => new Promise<void>(resolve =>
  {
    requestAnimationFrame(() => resolve());
  }));

  it('offers MZ\'s five buttons, and writes a button\'s tone at once', () =>
  {
    // Arrange.
    const { onChange } = renderTone(TINT, [ 0, 0, 0, 0 ]);

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Night' }));

    // Assert.
    expect([ [ 'Normal', 'Dark', 'Sepia', 'Sunset', 'Night' ].map(name => screen.queryByRole('button', { name }) !== null), onChange.mock.calls ])
      .toStrictEqual([ [ true, true, true, true, true ], [ [ [ -68, -68, 0, 68 ] ] ] ]);
  });

  it('shows the button the command\'s tone matches as picked, and none for a tone a step away from it', () =>
  {
    // Arrange: the command holding Sepia.
    const { rerender } = renderTone(TINT, [ 34, -34, -68, 170 ]);
    const picked = () => [ 'Normal', 'Sepia' ].map(name => screen.getByRole('button', { name }).classList.contains('MuiButton-contained'));
    const atSepia = picked();

    // Act: its gray one step down.
    rerender([ 34, -34, -68, 169 ]);

    // Assert.
    expect([ atSepia, picked() ])
      .toStrictEqual([ [ false, true ], [ false, false ] ]);
  });

  it('writes a number typed for a channel, kept within the channel\'s bounds, the other three as they were', () =>
  {
    // Arrange: the command holding Sepia.
    const { onChange } = renderTone(TINT, [ 34, -34, -68, 170 ]);
    const red = screen.getByLabelText('Red amount');
    const gray = screen.getByLabelText('Gray amount');

    // Act: red typed past its top, then gray typed below its bottom.
    fireEvent.change(red, { target: { value: '300' } });
    fireEvent.blur(red);
    fireEvent.change(gray, { target: { value: '-5' } });
    fireEvent.blur(gray);

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ [ 255, -34, -68, 170 ] ], [ [ 34, -34, -68, 0 ] ] ]);
  });

  it('writes nothing for a channel left empty or not a number', () =>
  {
    // Arrange.
    const { onChange } = renderTone(TINT, [ 0, 0, 0, 0 ]);
    const red = screen.getByLabelText('Red amount');

    // Act: emptied, then given words.
    fireEvent.change(red, { target: { value: ' ' } });
    fireEvent.blur(red);
    fireEvent.change(red, { target: { value: 'dark' } });
    fireEvent.blur(red);

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([]);
  });

  it('writes a slider\'s move once, as it lands', () =>
  {
    // Arrange.
    const { onChange } = renderTone(TINT, [ 0, 0, 0, 0 ]);

    // Act: the green slider moved a step by its keys.
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Green' }), { key: 'ArrowRight' });

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ [ 0, 1, 0, 0 ] ] ]);
  });

  it('offers a window\'s colour red, green and blue alone, with no buttons, and never changes its fourth number', () =>
  {
    // Arrange: a window colour holding a fourth number the game never reads.
    const { onChange } = renderTone(WINDOW, [ 10, 20, 30, 99 ]);
    const red = screen.getByLabelText('Red amount');

    // Act.
    fireEvent.change(red, { target: { value: '40' } });
    fireEvent.blur(red);

    // Assert.
    expect([ screen.queryByLabelText('Gray'), screen.queryByRole('button', { name: 'Night' }), screen.getByLabelText('Blue') !== null, onChange.mock.calls ])
      .toStrictEqual([ null, null, true, [ [ [ 40, 20, 30, 99 ] ] ] ]);
  });

  it('tints the sample scene by the engine\'s own math on a list on no map', async () =>
  {
    // Arrange: the preview's canvas watched, the command holding Night.
    const puts = watchPreview();

    // Act.
    renderTone(TINT, [ -68, -68, 0, 68 ]);
    await nextFrame();

    // Assert: the whole preview put, its top left the sample's sky (96, 156, 255) under Night.
    const [ put ] = puts;
    expect([ puts.length, put.width, put.height, [ ...put.data.slice(0, 4) ] ])
      .toStrictEqual([ 1, 288, 160, [ 49, 93, 234, 255 ] ]);
  });

  it('tints a window\'s colour without gray, whatever its fourth number holds', async () =>
  {
    // Arrange: the preview's canvas watched, a window colour holding a fourth number the game never reads.
    const puts = watchPreview();

    // Act.
    renderTone(WINDOW, [ 40, 0, -40, 255 ]);
    await nextFrame();

    // Assert: its top left the sample window's back (64, 96, 168) under red and blue alone, the 255 never read as gray.
    expect([ ...puts[0].data.slice(0, 4) ])
      .toStrictEqual([ 104, 96, 128, 255 ]);
  });

  describe('the real commands', () =>
  {
    /*
     * The fields read from the catalog itself rather than built here, so a command moved off the tone editor, or a
     * window's colour given a gray, shows: Tint Screen and Tint Picture take the whole tone editor, Change Window Color
     * takes it without gray or buttons, and Flash Screen's colour stays on its own control, whose fourth number is how
     * strong the flash is.
     */

    /**
     * The colour field of a command MZ ships.
     * @param {number} code The command's code.
     * @returns {CommandField} Its colour field.
     */
    const colourFieldOf = (code: number): CommandField =>
    {
      const entry = BUILT_IN_ENTRIES.find(candidate => candidate.code === code) as CommandCatalogEntry;
      return entry.fields.find(field => field.kind === 'color') as CommandField;
    };

    /**
     * What the drawn control offers: MZ's buttons, a gray, a red, and the fourth number's name on the old control.
     * @returns {(string | boolean)[]} Whether Night, Gray, Red and Strength are there, and whether a preview is.
     */
    const offered = () => [
      screen.queryByRole('button', { name: 'Night' }) !== null,
      screen.queryByRole('slider', { name: 'Gray' }) !== null,
      screen.queryByRole('slider', { name: 'Red' }) !== null,
      screen.queryByLabelText('Strength') !== null,
      screen.queryByTestId('tone-preview') !== null,
    ];

    it.each([
      [ 'Tint Screen', 223 ],
      [ 'Tint Picture', 234 ],
    ])('gives %s the whole tone editor', (_name, code) =>
    {
      // Arrange.
      const field = colourFieldOf(code);

      // Act.
      renderTone(field, [ 0, 0, 0, 0 ]);

      // Assert.
      expect(offered())
        .toStrictEqual([ true, true, true, false, true ]);
    });

    it('gives Change Window Color the tone editor without gray or buttons', () =>
    {
      // Arrange.
      const field = colourFieldOf(138);

      // Act.
      renderTone(field, [ 0, 0, 0, 0 ]);

      // Assert.
      expect(offered())
        .toStrictEqual([ false, false, true, false, true ]);
    });

    it('keeps Flash Screen on its own colour control', () =>
    {
      // Arrange.
      const field = colourFieldOf(224);

      // Act.
      renderTone(field, [ 255, 255, 255, 170 ]);

      // Assert.
      expect(offered())
        .toStrictEqual([ false, false, false, true, false ]);
    });
  });
});
