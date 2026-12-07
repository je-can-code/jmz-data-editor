/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import { EditorEnvironmentProvider, EMPTY_ENVIRONMENT } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { FacePicker, matchingSheets } from '../../../../src/mapEditor/views/commandEditors/FacePicker.tsx';

/*
 * The face picker is how an author puts a face on a message, and it owes them a way to find the face without
 * opening sheets one by one: every sheet the project has, each with its eight faces, narrowed by typing part of a
 * sheet's name in any case, with the face already chosen marked and one click settling the sheet and the face
 * together. Escape folds the gallery away, as it closes the command search. Without a server that can list the faces
 * folder, the sheet's name and the face's number are typed instead, so the picker still works everywhere.
 */
describe('matchingSheets', () =>
{
  it('keeps the sheets whose names hold what was typed, in any case, in their own order', () =>
  {
    // Arrange: two sheets that match and one that does not.
    const sheets = [ 'Actor1', 'Nature', 'People-Actor2' ];

    // Act.
    const matched = matchingSheets(sheets, ' ACT ');

    // Assert.
    expect(matched)
      .toStrictEqual([ 'Actor1', 'People-Actor2' ]);
  });

  it('keeps every sheet when nothing is typed', () =>
  {
    // Arrange: nothing beyond the sheets.
    const sheets = [ 'Actor1', 'Nature' ];

    // Act.
    const matched = matchingSheets(sheets, '');

    // Assert.
    expect(matched)
      .toStrictEqual([ 'Actor1', 'Nature' ]);
  });
});

describe('FacePicker', () =>
{
  /**
   * A server stand-in that lists three sheets and addresses their images.
   * @returns {MapEditorApi} The stand-in.
   */
  const buildApi = (): MapEditorApi => ({
    imageUrl: (folder: string, name: string) => `img/${folder}/${name}.png`,
    listImages: async () => [ 'Actor1', 'Actor2', 'Nature' ],
  }) as unknown as MapEditorApi;

  /**
   * Renders the picker over a server, waits for the sheets to be listed, and opens it.
   * @param {{ faceName?: string, faceIndex?: number, api?: MapEditorApi | null }} options The face already chosen, and the server.
   * @returns {Promise<{ onChange: ReturnType<typeof vi.fn> }>} What a new face is handed to.
   */
  const openPicker = async (options: { faceName?: string; faceIndex?: number; api?: MapEditorApi | null } = {}) =>
  {
    const { faceName = '', faceIndex = 0, api = buildApi() } = options;
    const onChange = vi.fn();
    const environment = api === null
      ? EMPTY_ENVIRONMENT
      : { api, headers: new PluginHeaderStore() };
    render(
      <EditorEnvironmentProvider environment={environment}>
        <FacePicker faceName={faceName} faceIndex={faceIndex} onChange={onChange}/>
      </EditorEnvironmentProvider>
    );
    await act(async () =>
    {
      await Promise.resolve();
    });
    const opener = faceName === ''
      ? 'Choose a face'
      : `Face: ${faceName} ${faceIndex + 1}`;
    fireEvent.click(screen.getByRole('button', { name: opener }));
    return { onChange };
  };

  /**
   * Names the sheets the gallery shows, top to bottom.
   * @returns {string[]} The sheets.
   */
  const shownSheets = (): string[] => screen.queryAllByRole('group').map(group => group.getAttribute('aria-label') ?? '');

  it('opens on every sheet, each with its eight faces', async () =>
  {
    // Arrange: nothing beyond the three sheets the server lists.

    // Act.
    await openPicker();

    // Assert.
    expect([ shownSheets(), screen.getAllByRole('group').map(group => within(group).getAllByRole('button').length) ])
      .toStrictEqual([ [ 'Actor1', 'Actor2', 'Nature' ], [ 8, 8, 8 ] ]);
  });

  it('narrows the sheets to those whose names hold what is typed', async () =>
  {
    // Arrange.
    await openPicker();

    // Act.
    fireEvent.change(screen.getByLabelText('Find a face sheet'), { target: { value: 'act' } });

    // Assert: the two actors stay, and Nature goes.
    expect(shownSheets())
      .toStrictEqual([ 'Actor1', 'Actor2' ]);
  });

  it('says so when no sheet matches', async () =>
  {
    // Arrange.
    await openPicker();

    // Act.
    fireEvent.change(screen.getByLabelText('Find a face sheet'), { target: { value: 'zzz' } });

    // Assert.
    expect([ screen.queryByText('No sheet matches.') !== null, shownSheets() ])
      .toStrictEqual([ true, [] ]);
  });

  it('picks the sheet and the face in one click, and folds the gallery away', async () =>
  {
    // Arrange.
    const { onChange } = await openPicker();

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Nature 3' }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ 'Nature', 2 ] ]);
    await waitFor(() =>
    {
      expect(screen.queryByLabelText('Find a face sheet'))
        .toBeNull();
    });
  });

  it('marks the face already chosen, and only that one', async () =>
  {
    // Arrange: the sixth face of the second sheet already chosen.

    // Act.
    await openPicker({ faceName: 'Actor2', faceIndex: 5 });

    // Assert: its neighbor on the sheet and its twin on the next sheet stay unmarked.
    expect([ 'Actor2 6', 'Actor2 5', 'Actor1 6' ].map(name => screen.getByRole('button', { name }).getAttribute('aria-pressed')))
      .toStrictEqual([ 'true', 'false', 'false' ]);
  });

  it('folds the gallery away on Escape, choosing nothing', async () =>
  {
    // Arrange.
    const { onChange } = await openPicker();

    // Act.
    fireEvent.keyDown(screen.getByLabelText('Find a face sheet'), { key: 'Escape' });

    // Assert.
    await waitFor(() =>
    {
      expect(screen.queryByLabelText('Find a face sheet'))
        .toBeNull();
    });
    expect(onChange.mock.calls)
      .toStrictEqual([]);
  });

  it('asks for the sheet by name when no server can list the faces', async () =>
  {
    // Arrange: no server at all.

    // Act.
    await openPicker({ api: null });

    // Assert.
    expect([ screen.queryByLabelText('Face sheet') !== null, screen.queryByLabelText('Find a face sheet') ])
      .toStrictEqual([ true, null ]);
  });
});
