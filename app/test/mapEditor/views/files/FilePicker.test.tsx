/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import type { FileSource } from '../../../../src/mapEditor/core/files/fileChoices.ts';
import { FilePicker } from '../../../../src/mapEditor/views/files/FilePicker.tsx';

/*
 * A file picker offers what a folder holds, asked of the server, and lists it again each time it opens, so a file
 * added while the editor is open is offered without a restart. It owes the field it edits the same promise every
 * control here owes its value: showing it never changes the field. So a name the folder lacks stays shown, flagged as
 * missing (but never before the listing says so), and a pick hands over only a name that differs. Where nothing can be
 * listed (no server, a server without listings, a listing that failed), the name is typed, as it always was. A chosen
 * picture shows beneath its picker. A listing that lands late, after a newer one, never replaces it.
 */
describe('FilePicker', () =>
{
  const MUSIC: FileSource = { kind: 'audio', folder: 'bgm' };
  const PARALLAXES: FileSource = { kind: 'image', folder: 'parallaxes' };

  /**
   * A listing that settles only when told to.
   * @returns {{ promise: Promise<string[]>, resolve: (files: string[]) => void, reject: (error: Error) => void }} The listing and its controls.
   */
  const deferredListing = () =>
  {
    let resolve: (files: string[]) => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const promise = new Promise<string[]>((onResolve, onReject) =>
    {
      resolve = onResolve;
      reject = onReject;
    });
    return { promise, resolve, reject };
  };

  /**
   * A server that lists sounds and pictures with the given answers, one per ask, the last repeating.
   * @param {object} answers What each listing answers, by kind.
   * @returns {{ api: MapEditorApi, listAudio: ReturnType<typeof vi.fn>, listImages: ReturnType<typeof vi.fn> }} The server and its listings.
   */
  const buildApi = (answers: { audio?: (() => Promise<string[]>)[]; images?: (() => Promise<string[]>)[] }) =>
  {
    /**
     * Answers the asks in turn, repeating the last.
     * @param {(() => Promise<string[]>)[]} turns The answers.
     * @returns {() => Promise<string[]>} The listing.
     */
    const inTurn = (turns: (() => Promise<string[]>)[]) =>
    {
      let asked = 0;
      return () =>
      {
        const answer = turns[Math.min(asked, turns.length - 1)];
        asked += 1;
        return answer();
      };
    };

    const listAudio = vi.fn<(folder: string) => Promise<string[]>>(inTurn(answers.audio ?? [ async () => [] ]));
    const listImages = vi.fn<(folder: string) => Promise<string[]>>(inTurn(answers.images ?? [ async () => [] ]));
    const api = {
      listAudio,
      listImages,
      imageUrl: (folder: string, name: string) => `img/${folder}/${name}`,
    } as unknown as MapEditorApi;
    return { api, listAudio, listImages };
  };

  /**
   * Draws a picker and records what it hands over.
   * @param {object} props The picker's label, value, source and server.
   * @returns {{ onChange: ReturnType<typeof vi.fn>, rerender: (value: string, source: FileSource) => void }} The record, and a way to draw it again.
   */
  const renderPicker = (props: { label?: string; value: string; source: FileSource; api: MapEditorApi | null }) =>
  {
    const onChange = vi.fn<(name: string) => void>();
    const label = props.label ?? 'Track';
    const view = render(<FilePicker label={label} value={props.value} source={props.source} api={props.api} onChange={onChange}/>);
    const rerender = (value: string, source: FileSource) =>
    {
      view.rerender(<FilePicker label={label} value={value} source={source} api={props.api} onChange={onChange}/>);
    };

    return { onChange, rerender };
  };

  /**
   * Reads the choices the open list offers, in order.
   * @returns {string[]} The choices' names.
   */
  const offered = (): string[] =>
  {
    return screen.getAllByRole('option').map(option => option.textContent ?? '');
  };

  it('lists the folder\'s files and hands over the one picked', async () =>
  {
    // Arrange.
    const { api, listAudio } = buildApi({ audio: [ async () => [ 'Battle1', 'Field1' ] ] });
    const { onChange } = renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    fireEvent.click(await screen.findByRole('option', { name: 'Field1' }));

    // Assert: every listing asked the picker's own folder.
    expect([ onChange.mock.calls, listAudio.mock.calls.every(([ folder ]) => folder === 'bgm') ])
      .toStrictEqual([ [ [ 'Field1' ] ], true ]);
  });

  it('offers no file first, and hands over an empty name for it', async () =>
  {
    // Arrange.
    const { api } = buildApi({ audio: [ async () => [ 'Battle1', 'Field1' ] ] });
    const { onChange } = renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    await screen.findByRole('option', { name: 'Field1' });
    const choices = offered();
    fireEvent.click(screen.getByRole('option', { name: 'None' }));

    // Assert.
    expect([ choices, onChange.mock.calls ])
      .toStrictEqual([ [ 'None', 'Battle1', 'Field1' ], [ [ '' ] ] ]);
  });

  it('clears to no file', async () =>
  {
    // Arrange.
    const { api } = buildApi({ audio: [ async () => [ 'Battle1', 'Field1' ] ] });
    const { onChange } = renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Act: the clear button shows only on hover, which this page never has, so it is found by its label.
    fireEvent.click(await screen.findByLabelText('Clear'));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ '' ] ]);
  });

  it('hands over nothing when the file already named is picked again', async () =>
  {
    // Arrange.
    const { api } = buildApi({ audio: [ async () => [ 'Battle1', 'Field1' ] ] });
    const { onChange } = renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    await screen.findByRole('option', { name: 'Field1' });
    fireEvent.click(screen.getByRole('option', { name: 'Battle1' }));

    // Assert.
    expect(onChange)
      .not.toHaveBeenCalled();
  });

  it('flags a name the folder lacks, and keeps it shown and on offer', async () =>
  {
    // Arrange.
    const { api } = buildApi({ audio: [ async () => [ 'Battle1' ] ] });
    const { onChange } = renderPicker({ value: 'Theme9', source: MUSIC, api });

    // Act.
    await screen.findByText('Missing from audio/bgm');
    const shown = (screen.getByLabelText('Track') as HTMLInputElement).value;
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    await screen.findByRole('option', { name: 'Battle1' });

    // Assert.
    expect([ shown, offered(), onChange.mock.calls ])
      .toStrictEqual([ 'Theme9', [ 'None', 'Theme9', 'Battle1' ], [] ]);
  });

  it('flags nothing while the folder is still being listed', () =>
  {
    // Arrange: a listing that never lands.
    const { api } = buildApi({ audio: [ () => deferredListing().promise ] });

    // Act.
    renderPicker({ value: 'Theme9', source: MUSIC, api });

    // Assert.
    expect([ (screen.getByLabelText('Track') as HTMLInputElement).value, screen.queryByText(/Missing from/u) ])
      .toStrictEqual([ 'Theme9', null ]);
  });

  it('offers only no file while the folder is still being listed and none is named', () =>
  {
    // Arrange: a listing that never lands.
    const { api } = buildApi({ audio: [ () => deferredListing().promise ] });
    renderPicker({ value: '', source: MUSIC, api });
    const input = screen.getByLabelText('Track') as HTMLInputElement;

    // Act.
    fireEvent.mouseDown(input);

    // Assert.
    expect([ input.value, offered() ])
      .toStrictEqual([ 'None', [ 'None' ] ]);
  });

  it('lists the folder again each time it opens, offering a file added since', async () =>
  {
    // Arrange: the second listing finds a file the first did not.
    const { api, listAudio } = buildApi({ audio: [ async () => [ 'Battle1' ], async () => [ 'Battle1', 'Boss1' ] ] });
    renderPicker({ value: 'Battle1', source: MUSIC, api });
    await waitFor(() => expect(listAudio)
      .toHaveBeenCalledTimes(1));

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Track'));

    // Assert.
    expect(await screen.findByRole('option', { name: 'Boss1' }))
      .toBeInTheDocument();
    expect(listAudio)
      .toHaveBeenCalledTimes(2);
  });

  it('keeps the newer listing when an older one lands after it', async () =>
  {
    // Arrange: the first listing is slow, and the one asked on opening comes back first.
    const slow = deferredListing();
    const { api } = buildApi({ audio: [ () => slow.promise, async () => [ 'Battle1', 'Boss1' ] ] });
    renderPicker({ value: 'Battle1', source: MUSIC, api });
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    await screen.findByRole('option', { name: 'Boss1' });

    // Act.
    await act(async () => slow.resolve([ 'Battle1' ]));

    // Assert.
    expect(offered())
      .toStrictEqual([ 'None', 'Battle1', 'Boss1' ]);
  });

  it('keeps the newer listing when an older one fails after it', async () =>
  {
    // Arrange: the first listing is slow, and the one asked on opening comes back first.
    const slow = deferredListing();
    const { api } = buildApi({ audio: [ () => slow.promise, async () => [ 'Battle1', 'Boss1' ] ] });
    renderPicker({ value: 'Battle1', source: MUSIC, api });
    fireEvent.mouseDown(screen.getByLabelText('Track'));
    await screen.findByRole('option', { name: 'Boss1' });

    // Act.
    await act(async () => slow.reject(new Error('gone')));

    // Assert: still a picker, not a typed name.
    expect([ offered(), screen.queryByText('From audio/bgm') ])
      .toStrictEqual([ [ 'None', 'Battle1', 'Boss1' ], null ]);
  });

  it('judges nothing against another folder\'s listing once moved onto a new folder', async () =>
  {
    // Arrange: the music lacks Theme9, and the ambience is never listed.
    const { api } = buildApi({ audio: [ async () => [ 'Battle1' ], () => deferredListing().promise ] });
    const { rerender } = renderPicker({ value: 'Theme9', source: MUSIC, api });
    await screen.findByText('Missing from audio/bgm');

    // Act.
    rerender('Theme9', { kind: 'audio', folder: 'bgs' });

    // Assert.
    expect(screen.queryByText(/Missing from/u))
      .toBeNull();
  });

  it('types the name without a server', () =>
  {
    // Arrange.
    const { onChange } = renderPicker({ value: 'Battle1', source: MUSIC, api: null });
    const input = screen.getByLabelText('Track');

    // Act.
    fireEvent.change(input, { target: { value: 'Field2' } });
    fireEvent.blur(input);

    // Assert.
    expect([ screen.queryByText('From audio/bgm') !== null, onChange.mock.calls ])
      .toStrictEqual([ true, [ [ 'Field2' ] ] ]);
  });

  it('types a sound\'s name where the server cannot list sounds', () =>
  {
    // Arrange: a server with listings for pictures only.
    const api = { listImages: async () => [ 'Mountains' ] } as unknown as MapEditorApi;

    // Act.
    renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Assert.
    expect([ screen.queryByText('From audio/bgm') !== null, screen.queryByRole('combobox') ])
      .toStrictEqual([ true, null ]);
  });

  it('types a picture\'s name where the server cannot list pictures', () =>
  {
    // Arrange: a server with listings for sounds only.
    const api = { listAudio: async () => [ 'Battle1' ] } as unknown as MapEditorApi;

    // Act.
    renderPicker({ label: 'Image', value: 'Mountains', source: PARALLAXES, api });

    // Assert.
    expect([ screen.queryByText('From img/parallaxes') !== null, screen.queryByRole('combobox') ])
      .toStrictEqual([ true, null ]);
  });

  it('types the name once the listing fails', async () =>
  {
    // Arrange.
    const { api } = buildApi({ audio: [ async () => Promise.reject(new Error('the server is down')) ] });

    // Act.
    renderPicker({ value: 'Battle1', source: MUSIC, api });

    // Assert.
    expect(await screen.findByText('From audio/bgm'))
      .toBeInTheDocument();
    expect(screen.queryByRole('combobox'))
      .toBeNull();
  });

  it('shows a chosen picture beneath its picker, from its folder', async () =>
  {
    // Arrange.
    const { api, listImages } = buildApi({ images: [ async () => [ 'Mountains', 'Sky' ] ] });

    // Act.
    renderPicker({ label: 'Image', value: 'Mountains', source: PARALLAXES, api });
    await waitFor(() => expect(listImages)
      .toHaveBeenCalledWith('parallaxes'));

    // Assert.
    expect(screen.getByRole('img', { name: 'Mountains' }))
      .toHaveAttribute('src', 'img/parallaxes/Mountains');
  });

  it('shows no picture for a name the folder lacks', async () =>
  {
    // Arrange.
    const { api } = buildApi({ images: [ async () => [ 'Sky' ] ] });

    // Act.
    renderPicker({ label: 'Image', value: 'Mountains', source: PARALLAXES, api });
    await screen.findByText('Missing from img/parallaxes');

    // Assert.
    expect(screen.queryByRole('img'))
      .toBeNull();
  });

  it('shows no picture when none is chosen', async () =>
  {
    // Arrange.
    const { api, listImages } = buildApi({ images: [ async () => [ 'Sky' ] ] });

    // Act.
    renderPicker({ label: 'Image', value: '', source: PARALLAXES, api });
    await waitFor(() => expect(listImages)
      .toHaveBeenCalled());

    // Assert: the picker is there, its picture is not.
    expect([ (screen.getByLabelText('Image') as HTMLInputElement).value, screen.queryByRole('img') ])
      .toStrictEqual([ 'None', null ]);
  });

  it('hides a picture that will not load', async () =>
  {
    // Arrange.
    const { api } = buildApi({ images: [ async () => [ 'Mountains' ] ] });
    renderPicker({ label: 'Image', value: 'Mountains', source: PARALLAXES, api });
    const picture = await screen.findByRole('img', { name: 'Mountains' });

    // Act.
    fireEvent.error(picture);

    // Assert.
    expect(screen.queryByRole('img'))
      .toBeNull();
  });

  it('shows no picture for a sound', async () =>
  {
    // Arrange.
    const { api, listAudio } = buildApi({ audio: [ async () => [ 'Battle1' ] ] });

    // Act.
    renderPicker({ value: 'Battle1', source: MUSIC, api });
    await waitFor(() => expect(listAudio)
      .toHaveBeenCalled());

    // Assert.
    expect(screen.queryByRole('img'))
      .toBeNull();
  });
});
