import { describe, expect, it, vi } from 'vitest';
import type { RmmzEventImage } from '../../../src/mapEditor/core/model/rmmzTypes.ts';
import { drawCharacterFrame } from '../../../src/mapEditor/render/characterCanvas.ts';

/*
 * The graphic picker's live preview and its sheet browser both draw one still frame of a character sheet, cropped
 * exactly where eventFrame says the engine would cut it, scaled from the engine's own tile size up to whatever
 * size the picker asks for. It draws nothing while the sheet has not loaded, and nothing at all for an image that
 * is currently showing a tile or no image, since those belong to someone else's preview, not this one's.
 */
describe('drawCharacterFrame', () =>
{
  const image = (overrides: Partial<RmmzEventImage> = {}): RmmzEventImage => ({
    tileId: 0,
    characterName: 'Actor1',
    direction: 2,
    pattern: 1,
    characterIndex: 0,
    ...overrides,
  });

  // a normal sheet, four characters across by two down, three patterns by four facings: 144 x 192 makes each
  // frame a tidy 12 x 24, so the pinned pixels below are exact rather than rounded.
  const sheet = { width: 144, height: 192 };

  it('crops the exact cell eventFrame names, scaled from the engine tile size to the size asked for', () =>
  {
    // Arrange: character 0, facing down, standing (pattern 1), drawn at twice the engine's own tile size.
    const context = { drawImage: vi.fn() };

    // Act.
    drawCharacterFrame(context, sheet as never, image(), 10, 20, 96);

    // Assert: block (0, 0), pattern column 1 of 3 so sx = 12, down is row 0 of 4 so sy = 0.
    expect(context.drawImage)
      .toHaveBeenCalledWith(sheet, 12, 0, 12, 24, 10, 20, 24, 48);
  });

  it('draws nothing once the image shows a tile instead, the near miss of a positive tileId on the same image', () =>
  {
    // Arrange.
    const context = { drawImage: vi.fn() };

    // Act.
    drawCharacterFrame(context, sheet as never, image({ tileId: 5 }), 0, 0, 48);

    // Assert.
    expect(context.drawImage)
      .not.toHaveBeenCalled();
  });

  it('draws nothing once the image shows nothing at all, the near miss of an empty sheet name instead of a tile', () =>
  {
    // Arrange.
    const context = { drawImage: vi.fn() };

    // Act.
    drawCharacterFrame(context, sheet as never, image({ characterName: '' }), 0, 0, 48);

    // Assert.
    expect(context.drawImage)
      .not.toHaveBeenCalled();
  });

  it('draws nothing while the sheet has not loaded yet', () =>
  {
    // Arrange: a character image, but no sheet to cut it from.
    const context = { drawImage: vi.fn() };

    // Act.
    drawCharacterFrame(context, null, image(), 0, 0, 48);

    // Assert.
    expect(context.drawImage)
      .not.toHaveBeenCalled();
  });

  it('shrinks a frame bigger than a tile to fit the cell whole, rather than cropping it', () =>
  {
    // Arrange: a `$` sheet of 192 x 256 is one character, three patterns by four facings, so each frame is 64 x 64,
    // as Jerald's and Rupert's are; drawn into a 56-pixel cell.
    const context = { drawImage: vi.fn() };
    const bigSheet = { width: 192, height: 256 };

    // Act.
    drawCharacterFrame(context, bigSheet as never, image({ characterName: '$chara_je' }), 0, 0, 56);

    // Assert: the whole 64 x 64 frame lands as 56 x 56, filling the cell exactly.
    expect(context.drawImage)
      .toHaveBeenCalledWith(bigSheet, 64, 0, 64, 64, 0, 0, 56, 56);
  });

  it('centres a frame shrunk to fit when it is taller than it is wide', () =>
  {
    // Arrange: a `$` sheet of 192 x 384 makes each frame 64 wide by 96 tall; drawn into a 48-pixel cell at (10, 20).
    const context = { drawImage: vi.fn() };
    const tallSheet = { width: 192, height: 384 };

    // Act.
    drawCharacterFrame(context, tallSheet as never, image({ characterName: '$tall' }), 10, 20, 48);

    // Assert: shrunk by half to 32 x 48, and moved right by 8 so it sits in the middle of the cell's width.
    expect(context.drawImage)
      .toHaveBeenCalledWith(tallSheet, 64, 0, 64, 96, 18, 20, 32, 48);
  });

  it('draws a frame exactly a tile in size as it always has, at the cell\'s corner', () =>
  {
    // Arrange: a normal sheet of 576 x 384 makes each frame 48 x 48, the engine's own tile size; drawn at 56.
    const context = { drawImage: vi.fn() };
    const tileSheet = { width: 576, height: 384 };

    // Act.
    drawCharacterFrame(context, tileSheet as never, image(), 0, 0, 56);

    // Assert: scaled like a tile, which here fills the cell, and never moved.
    expect(context.drawImage)
      .toHaveBeenCalledWith(tileSheet, 48, 0, 48, 48, 0, 0, 56, 56);
  });
});
