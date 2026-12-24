/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import { EditorEnvironmentProvider, EMPTY_ENVIRONMENT } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { ActorCharacterPicker } from '../../../../src/presentation/boards/actors/ActorCharacterPicker.tsx';

/*
 * An actor's walking sprite is picked the way the face beside it is: the sprite chosen now is a button that unfolds
 * the character gallery, one click on a character hands back its sheet and place and folds the gallery away, and
 * Escape folds it too, choosing nothing. A chosen sprite is named beside it, since the picture alone does not say
 * which file it is, and it can be removed outright. Without a server that can list the characters folder, the sheet's
 * name is typed instead, so the picker still works everywhere.
 */
describe('ActorCharacterPicker', () =>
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
   * Renders the picker over a server, waits for the characters folder to be listed, and unfolds the gallery.
   * @param {{ characterName?: string, characterIndex?: number, api?: MapEditorApi | null }} options The sprite already chosen, and the server.
   * @returns {Promise<{ onChange: ReturnType<typeof vi.fn> }>} What a new sprite is handed to.
   */
  const openPicker = async (options: { characterName?: string; characterIndex?: number; api?: MapEditorApi | null } = {}) =>
  {
    const { characterName = '', characterIndex = 0, api = buildApi() } = options;
    const onChange = vi.fn();
    const environment = api === null
      ? EMPTY_ENVIRONMENT
      : { api, headers: new PluginHeaderStore() };
    render(
      <EditorEnvironmentProvider environment={environment}>
        <ActorCharacterPicker characterName={characterName} characterIndex={characterIndex} onChange={onChange}/>
      </EditorEnvironmentProvider>
    );
    await act(async () =>
    {
      await Promise.resolve();
    });
    const opener = characterName === ''
      ? 'Choose a sprite'
      : `Sprite: ${characterName}`;
    fireEvent.click(screen.getByRole('button', { name: opener }));
    return { onChange };
  };

  it('picks a character in one click, and folds the gallery away', async () =>
  {
    // Arrange.
    const { onChange } = await openPicker();

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'People1 3' }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ 'People1', 2 ] ]);
    await waitFor(() =>
    {
      expect(screen.queryByLabelText('Find a character'))
        .toBeNull();
    });
  });

  it('opens on the sprite already chosen, marked', async () =>
  {
    // Arrange: nothing beyond a big sheet already chosen.

    // Act.
    await openPicker({ characterName: '$Cat' });

    // Assert: the cat is marked, and the hero beside it is not.
    expect([ '$Cat', '$Hero' ].map(name => screen.getByRole('button', { name }).getAttribute('aria-pressed')))
      .toStrictEqual([ 'true', 'false' ]);
  });

  it('folds the gallery away on Escape, choosing nothing', async () =>
  {
    // Arrange.
    const { onChange } = await openPicker();

    // Act.
    fireEvent.keyDown(screen.getByLabelText('Find a character'), { key: 'Escape' });

    // Assert.
    await waitFor(() =>
    {
      expect(screen.queryByLabelText('Find a character'))
        .toBeNull();
    });
    expect(onChange.mock.calls)
      .toStrictEqual([]);
  });

  it('names the chosen sprite beside it', async () =>
  {
    // Arrange: nothing beyond the third character of a sheet of eight already chosen.

    // Act.
    render(
      <EditorEnvironmentProvider environment={{ api: buildApi(), headers: new PluginHeaderStore() }}>
        <ActorCharacterPicker characterName={'People1'} characterIndex={2} onChange={vi.fn()}/>
      </EditorEnvironmentProvider>
    );
    await act(async () =>
    {
      await Promise.resolve();
    });

    // Assert.
    expect(screen.queryByText('People1 3'))
      .not.toBeNull();
  });

  it('removes a chosen sprite', async () =>
  {
    // Arrange.
    const { onChange } = await openPicker({ characterName: '$Cat' });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Remove sprite' }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ '', 0 ] ]);
  });

  it('commits a typed sheet when one of its characters is clicked', async () =>
  {
    // Arrange: no server, so the sheet is named by hand.
    const { onChange } = await openPicker({ api: null });
    fireEvent.change(screen.getByLabelText('Character sheet'), { target: { value: 'People1' } });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'People1 2' }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ 'People1', 1 ] ]);
  });

  it('asks for the sheet by name when no server can list the characters', async () =>
  {
    // Arrange: no server at all.

    // Act.
    await openPicker({ api: null });

    // Assert.
    expect([ screen.queryByLabelText('Character sheet') !== null, screen.queryByLabelText('Find a character') ])
      .toStrictEqual([ true, null ]);
  });
});
