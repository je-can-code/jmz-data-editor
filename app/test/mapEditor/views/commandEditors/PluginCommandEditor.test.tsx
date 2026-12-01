/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import type { CommandCatalogEntry } from '../../../../src/mapEditor/core/commands/catalogTypes.ts';
import { parsePluginHeader } from '../../../../src/mapEditor/core/commands/pluginHeaders/parsePluginHeader.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import type { RmmzEventCommand } from '../../../../src/mapEditor/core/model/rmmzTypes.ts';
import { EditorEnvironmentProvider } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { PluginCommandEditor } from '../../../../src/mapEditor/views/commandEditors/PluginCommandEditor.tsx';

/*
 * A plugin command whose header names a face sheet from img/faces followed by its index picks its face the way Show
 * Text does: one picker for both, the index having no input of its own, and both written in one change as the text
 * plugin arguments keep. Picking no face puts the index back to the plugin's own value for none (J-Log's -1). The
 * other arguments edit as they always did. The command here is J-Log's Add DiaLog, its header written out as the
 * plugin ships it.
 */
describe('PluginCommandEditor', () =>
{
  /**
   * J-Log's Add DiaLog, as its header declares it.
   */
  const HEADER = [
    '/*:',
    ' * @command addDiaLog',
    ' * @text Add DiaLog',
    ' * @arg lines',
    ' * @type multiline_string',
    ' * @text Message',
    ' * @arg faceName',
    ' * @type file',
    ' * @dir img/faces',
    ' * @text Face Filename',
    ' * @arg faceIndex',
    ' * @type number',
    ' * @min -1',
    ' * @max 7',
    ' * @text Face Index',
    ' * @default -1',
    ' */',
  ].join('\n');

  /**
   * Draws the editor over an Add DiaLog showing face 5 of face_je, with a server that lists two face sheets.
   * @returns {ReturnType<typeof vi.fn>} What the editor handed on.
   */
  const renderDialog = () =>
  {
    const onChange = vi.fn<(command: RmmzEventCommand, continuation: readonly RmmzEventCommand[]) => void>();
    const headers = new PluginHeaderStore();
    headers.set([ parsePluginHeader('j/log/J-Log', HEADER) ], [ { name: 'j/log/J-Log', status: true, description: '', parameters: {} } ]);
    const api = {
      listImages: async (folder: string) => (folder === 'faces' ? [ 'face_je', 'face_rp' ] : []),
      imageUrl: (folder: string, name: string) => `img/${folder}/${name}`,
    } as unknown as MapEditorApi;
    const command: RmmzEventCommand = {
      code: 357,
      indent: 0,
      parameters: [ 'j/log/J-Log', 'addDiaLog', 'Add DiaLog', { lines: 'Hello', faceName: 'face_je', faceIndex: '4' } ],
    };
    render(
      <EditorEnvironmentProvider environment={{ api, headers }}>
        <PluginCommandEditor entry={{} as CommandCatalogEntry} command={command} continuation={[]} onChange={onChange}/>
      </EditorEnvironmentProvider>
    );
    return onChange;
  };

  /**
   * Reads the arguments of the last command the editor handed on.
   * @param {ReturnType<typeof vi.fn>} onChange The record.
   * @returns {unknown} The arguments.
   */
  const lastArgs = (onChange: ReturnType<typeof vi.fn>) =>
  {
    const [ command ] = onChange.mock.calls.at(-1) as [ RmmzEventCommand ];
    return command.parameters[3];
  };

  it('shows the face as one picker, with no input of its own for the index', () =>
  {
    // Arrange.

    // Act.
    renderDialog();

    // Assert: the message still edits as text.
    expect([
      screen.queryByRole('button', { name: 'Face: face_je 5' }) !== null,
      screen.queryByLabelText('Face Index'),
      screen.queryByLabelText('Face Filename'),
      screen.queryByLabelText('Message') !== null,
    ])
      .toStrictEqual([ true, null, null, true ]);
  });

  it('picks the sheet and the face on it in one change', async () =>
  {
    // Arrange.
    const onChange = renderDialog();

    // Act: open the picker, then pick the second face on the sheet shown.
    fireEvent.click(screen.getByRole('button', { name: 'Face: face_je 5' }));
    fireEvent.click(await screen.findByRole('button', { name: 'face_je 2' }));

    // Assert.
    expect([ onChange.mock.calls.length, lastArgs(onChange) ])
      .toStrictEqual([ 1, { lines: 'Hello', faceName: 'face_je', faceIndex: '1' } ]);
  });

  it('picks no face, putting the index back to J-Log\'s value for none', () =>
  {
    // Arrange.
    const onChange = renderDialog();

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'No face' }));

    // Assert.
    expect(lastArgs(onChange))
      .toStrictEqual({ lines: 'Hello', faceName: '', faceIndex: '-1' });
  });
});
