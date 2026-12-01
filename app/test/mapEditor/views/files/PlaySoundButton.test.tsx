/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import type { SoundPlayer } from '../../../../src/mapEditor/views/commandList/commandListResources.ts';
import { PlaySoundButton } from '../../../../src/mapEditor/views/files/PlaySoundButton.tsx';

/*
 * The play button previews a sound the way the game would play it: from the server, at the sound's own volume and
 * pitch. It is offered only when all three things it needs are there (a file, a server, and an audio folder to find
 * the file in); missing any one of them greys it out. No sound plays: the player is a stub.
 */
describe('PlaySoundButton', () =>
{
  const API = { audioUrl: (folder: string, name: string) => `audio/${folder}/${name}` } as unknown as MapEditorApi;

  /**
   * Draws the button for a sound and records what it plays.
   * @param {object} props The server, the folder and the file.
   * @returns {ReturnType<typeof vi.fn>} What it played.
   */
  const renderButton = (props: { api: MapEditorApi | null; folder: string; name: string }) =>
  {
    const playSound = vi.fn<SoundPlayer>();
    render(<PlaySoundButton api={props.api} folder={props.folder} name={props.name} volume={70} pitch={120} playSound={playSound}/>);
    return playSound;
  };

  it('plays the sound from the server, at its volume and pitch', () =>
  {
    // Arrange.
    const playSound = renderButton({ api: API, folder: 'bgm', name: 'Town' });

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Play sound' }));

    // Assert.
    expect(playSound.mock.calls)
      .toStrictEqual([ [ 'audio/bgm/Town', { volume: 70, pitch: 120 } ] ]);
  });

  it('is greyed out for a sound with no file', () =>
  {
    // Arrange.

    // Act.
    renderButton({ api: API, folder: 'bgm', name: '' });

    // Assert.
    expect(screen.getByRole('button', { name: 'Play sound' }))
      .toBeDisabled();
  });

  it('is greyed out without a server', () =>
  {
    // Arrange.

    // Act.
    renderButton({ api: null, folder: 'bgm', name: 'Town' });

    // Assert.
    expect(screen.getByRole('button', { name: 'Play sound' }))
      .toBeDisabled();
  });

  it('is greyed out for a folder that holds no sounds', () =>
  {
    // Arrange.

    // Act.
    renderButton({ api: API, folder: 'movies', name: 'Intro' });

    // Assert.
    expect(screen.getByRole('button', { name: 'Play sound' }))
      .toBeDisabled();
  });
});
