/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import type { RmmzEventImage } from '../../../../src/mapEditor/core/model/rmmzTypes.ts';
import { EditorEnvironmentProvider, EMPTY_ENVIRONMENT } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { GraphicPicker } from '../../../../src/mapEditor/views/eventPage/GraphicPicker.tsx';

/*
 * The graphic picker's character half owes an author the character gallery exactly when they ask for a character:
 * choosing the character half unfolds it, while a page that opens already showing a character keeps it folded behind
 * a button, so opening an event never buries the page under a wall of sprites. While folded, the character chosen is
 * named beside that button, since the picture alone does not say which file it is. One click in the gallery settles
 * the page on that character, clearing any tile so the character is what draws, and folds the gallery away; Escape
 * folds it too, changing nothing. Without a server that can list the characters folder, the sheet's name is typed
 * instead.
 */
describe('GraphicPicker', () =>
{
  beforeEach(() =>
  {
    // jsdom lays nothing out and draws nothing, so the gallery measures no width and its characters draw blank.
    vi.stubGlobal('ResizeObserver', class
    {
      observe(): void
      {
        // nothing is ever resized here.
      }

      disconnect(): void
      {
        // nothing to stop watching.
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as unknown as HTMLCanvasElement['getContext']);
  });

  afterEach(() =>
  {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /**
   * A server stand-in that lists three character sheets and finds no file for any of them.
   * @returns {MapEditorApi} The stand-in.
   */
  const buildApi = (): MapEditorApi => ({
    imageUrl: (folder: string, name: string) => `img/${folder}/${name}.png`,
    listImages: async () => [ '$Hero', 'People1', '$Cat' ],
    loadImage: async () => null,
  }) as unknown as MapEditorApi;

  /**
   * A page's image, showing nothing unless told otherwise.
   * @param {Partial<RmmzEventImage>} overrides What the page shows instead.
   * @returns {RmmzEventImage} The image.
   */
  const image = (overrides: Partial<RmmzEventImage> = {}): RmmzEventImage => ({
    tileId: 0,
    characterName: '',
    direction: 4,
    pattern: 1,
    characterIndex: 0,
    ...overrides,
  });

  /**
   * Renders the picker over a server and waits for the characters folder to be listed.
   * @param {{ value: RmmzEventImage, api?: MapEditorApi | null }} options The page's image, and the server.
   * @returns {Promise<{ onChange: ReturnType<typeof vi.fn> }>} What a new image is handed to.
   */
  const renderPicker = async (options: { value: RmmzEventImage; api?: MapEditorApi | null }) =>
  {
    const { value, api = buildApi() } = options;
    const onChange = vi.fn();
    const environment = api === null
      ? EMPTY_ENVIRONMENT
      : { api, headers: new PluginHeaderStore() };
    render(
      <EditorEnvironmentProvider environment={environment}>
        <GraphicPicker value={value} onChange={onChange} tileset={null}/>
      </EditorEnvironmentProvider>
    );
    await act(async () =>
    {
      await Promise.resolve();
    });
    return { onChange };
  };

  it('unfolds the gallery when the character half is chosen', async () =>
  {
    // Arrange: a page showing nothing.
    await renderPicker({ value: image() });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Character' }));

    // Assert.
    expect(screen.queryByLabelText('Find a character'))
      .not.toBeNull();
  });

  it('settles the page on a character in one click, clearing its tile, and folds the gallery away', async () =>
  {
    // Arrange: a page showing a tile, switched to the character half.
    const { onChange } = await renderPicker({ value: image({ tileId: 5 }) });
    fireEvent.click(screen.getByRole('button', { name: 'Character' }));

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'People1 3' }));

    // Assert: the direction and pattern stay as they were.
    expect([ onChange.mock.calls, screen.queryByLabelText('Find a character') ])
      .toStrictEqual([ [ [ { tileId: 0, characterName: 'People1', direction: 4, pattern: 1, characterIndex: 2 } ] ], null ]);
  });

  it('opens a page already showing a character with the gallery folded behind a button', async () =>
  {
    // Arrange: nothing beyond a page showing a character.

    // Act.
    await renderPicker({ value: image({ characterName: '$Cat' }) });

    // Assert.
    expect([ screen.queryByLabelText('Find a character'), screen.queryByRole('button', { name: 'Change character' }) !== null ])
      .toStrictEqual([ null, true ]);
  });

  it('names the character chosen beside the button that unfolds the gallery', async () =>
  {
    // Arrange: nothing beyond a page showing the third character of a sheet of eight.

    // Act.
    await renderPicker({ value: image({ characterName: 'People1', characterIndex: 2 }) });

    // Assert.
    expect(screen.getByRole('button', { name: 'Change character' }).parentElement?.textContent)
      .toBe('Change characterPeople1 3');
  });

  it('offers to choose a character, naming none, once Escape folds the gallery over a page without one', async () =>
  {
    // Arrange: a page showing nothing, its gallery unfolded from the character half.
    await renderPicker({ value: image() });
    fireEvent.click(screen.getByRole('button', { name: 'Character' }));

    // Act.
    fireEvent.keyDown(screen.getByLabelText('Find a character'), { key: 'Escape' });

    // Assert.
    expect(screen.getByRole('button', { name: 'Choose a character' }).parentElement?.textContent)
      .toBe('Choose a character');
  });

  it('unfolds the gallery from its button, and folds it away on Escape, changing nothing', async () =>
  {
    // Arrange: a page showing a character, its gallery unfolded from the button.
    const { onChange } = await renderPicker({ value: image({ characterName: '$Cat' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Change character' }));
    const unfolded = screen.queryByLabelText('Find a character') !== null;

    // Act.
    fireEvent.keyDown(screen.getByLabelText('Find a character'), { key: 'Escape' });

    // Assert.
    expect([ unfolded, screen.queryByLabelText('Find a character'), onChange.mock.calls ])
      .toStrictEqual([ true, null, [] ]);
  });

  it('commits a typed sheet when one of its characters is clicked', async () =>
  {
    // Arrange: no server, so the sheet is named by hand on the character half.
    const { onChange } = await renderPicker({ value: image(), api: null });
    fireEvent.click(screen.getByRole('button', { name: 'Character' }));
    fireEvent.change(screen.getByLabelText('Character sheet'), { target: { value: 'People1' } });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'People1 4' }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ { tileId: 0, characterName: 'People1', direction: 4, pattern: 1, characterIndex: 3 } ] ]);
  });

  it('asks for the sheet by name when no server can list the characters', async () =>
  {
    // Arrange: no server at all.
    await renderPicker({ value: image(), api: null });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Character' }));

    // Assert.
    expect([ screen.queryByLabelText('Character sheet') !== null, screen.queryByLabelText('Find a character') ])
      .toStrictEqual([ true, null ]);
  });
});
