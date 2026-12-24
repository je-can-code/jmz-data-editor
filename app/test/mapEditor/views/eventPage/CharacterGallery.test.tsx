/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import { EditorEnvironmentProvider, EMPTY_ENVIRONMENT } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { CharacterGallery } from '../../../../src/mapEditor/views/eventPage/CharacterGallery.tsx';

/*
 * The character gallery is how an author finds a character by sight rather than by a sheet's file name, and it owes
 * them the whole folder at a glance: every character standing and facing down, a big sheet's one character and a
 * sheet of eight's eight, narrowed by typing part of a sheet's name in any case, with the character already chosen
 * marked and one click handing back the sheet and the character together. Escape asks to close, picking nothing. A
 * project's folder can run past a thousand sheets, so the gallery owes the window restraint too: it draws only the
 * rows in view, it opens on the character already chosen however far down the folder that is, and a narrowed search
 * starts again from its top rather than staying scrolled where the longer list left it.
 */
describe('CharacterGallery', () =>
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
   * Renders the gallery over sheets, without a server, so no sheet ever loads.
   * @param {{ sheets: readonly string[], characterName?: string, characterIndex?: number }} options The sheets, and the character already chosen.
   * @returns {{ onPick: ReturnType<typeof vi.fn>, onClose: ReturnType<typeof vi.fn> }} What a pick and a close are handed to.
   */
  const renderGallery = (options: { sheets: readonly string[]; characterName?: string; characterIndex?: number }) =>
  {
    const { sheets, characterName = '', characterIndex = 0 } = options;
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(
      <EditorEnvironmentProvider environment={EMPTY_ENVIRONMENT}>
        <CharacterGallery sheets={sheets} characterName={characterName} characterIndex={characterIndex} onPick={onPick} onClose={onClose}/>
      </EditorEnvironmentProvider>
    );
    return { onPick, onClose };
  };

  /**
   * Names the characters the gallery draws right now, in reading order.
   * @returns {string[]} The characters.
   */
  const shownCharacters = (): string[] => screen.queryAllByRole('button').map(button => button.getAttribute('aria-label') ?? '');

  /**
   * A folder of big sheets far too long to draw at once: three hundred of them, numbered from zero.
   * @returns {string[]} The sheets.
   */
  const longFolder = (): string[] => Array.from({ length: 300 }, (_, index) => `$npc-${String(index).padStart(3, '0')}`);

  /**
   * Counts the characters on the gallery's first row.
   * @returns {number} How many sit on it.
   */
  const firstRowLength = (): number => screen.getAllByRole('button')[0].parentElement?.querySelectorAll('button').length ?? 0;

  it('fits as many characters across a row as its width holds', () =>
  {
    // Arrange: a gallery 400 pixels wide, room for seven characters beside its scrollbar, over ten big sheets.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);

    // Act.
    renderGallery({ sheets: longFolder().slice(0, 10) });

    // Assert.
    expect(firstRowLength())
      .toBe(7);
  });

  it('never fits fewer than four across, the width of a sheet of eight', () =>
  {
    // Arrange: a gallery too narrow for even two characters, over ten big sheets.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(100);

    // Act.
    renderGallery({ sheets: longFolder().slice(0, 10) });

    // Assert.
    expect(firstRowLength())
      .toBe(4);
  });

  it('shows every character: one for a big sheet, and eight for a sheet of eight', () =>
  {
    // Arrange: nothing beyond the three sheets.

    // Act.
    renderGallery({ sheets: [ '$Hero', 'People1', '$Cat' ] });

    // Assert.
    expect(shownCharacters())
      .toStrictEqual([ '$Hero', 'People1 1', 'People1 2', 'People1 3', 'People1 4', 'People1 5', 'People1 6', 'People1 7', 'People1 8', '$Cat' ]);
  });

  it('narrows the characters to the sheets whose names hold what is typed, in any case', () =>
  {
    // Arrange.
    renderGallery({ sheets: [ '$Hero', '$Heroine', '$Cat' ] });

    // Act.
    fireEvent.change(screen.getByLabelText('Find a character'), { target: { value: 'HERO' } });

    // Assert: both heroes stay, and the cat goes.
    expect(shownCharacters())
      .toStrictEqual([ '$Hero', '$Heroine' ]);
  });

  it('says so when no sheet matches', () =>
  {
    // Arrange.
    renderGallery({ sheets: [ '$Hero', '$Cat' ] });

    // Act.
    fireEvent.change(screen.getByLabelText('Find a character'), { target: { value: 'zzz' } });

    // Assert.
    expect([ screen.queryByText('No character matches.') !== null, shownCharacters() ])
      .toStrictEqual([ true, [] ]);
  });

  it('hands back the sheet and the character in one click', () =>
  {
    // Arrange.
    const { onPick } = renderGallery({ sheets: [ '$Hero', 'People1' ] });

    // Act: the third character of the sheet of eight, then the big sheet's one character.
    fireEvent.click(screen.getByRole('button', { name: 'People1 3' }));
    fireEvent.click(screen.getByRole('button', { name: '$Hero' }));

    // Assert.
    expect(onPick.mock.calls)
      .toStrictEqual([ [ 'People1', 2 ], [ '$Hero', 0 ] ]);
  });

  it('marks the character already chosen, and only that one', () =>
  {
    // Arrange: the sixth character of People1 already chosen.

    // Act.
    renderGallery({ sheets: [ 'People1', 'People2' ], characterName: 'People1', characterIndex: 5 });

    // Assert: its neighbor on the sheet and its twin on the next sheet stay unmarked.
    expect([ 'People1 6', 'People1 5', 'People2 6' ].map(name => screen.getByRole('button', { name }).getAttribute('aria-pressed')))
      .toStrictEqual([ 'true', 'false', 'false' ]);
  });

  it('asks to close on Escape, picking nothing', () =>
  {
    // Arrange.
    const { onPick, onClose } = renderGallery({ sheets: [ '$Hero' ] });

    // Act.
    fireEvent.keyDown(screen.getByLabelText('Find a character'), { key: 'Escape' });

    // Assert.
    expect([ onClose.mock.calls.length, onPick.mock.calls ])
      .toStrictEqual([ 1, [] ]);
  });

  it('lets every other key through to the search box, asking nothing', () =>
  {
    // Arrange.
    const { onClose } = renderGallery({ sheets: [ '$Hero' ] });

    // Act: a letter, as typing a search presses.
    const letThrough = fireEvent.keyDown(screen.getByLabelText('Find a character'), { key: 'a' });

    // Assert.
    expect([ letThrough, onClose.mock.calls.length ])
      .toStrictEqual([ true, 0 ]);
  });

  it('draws only the rows in view, from a folder far too long to draw at once', () =>
  {
    // Arrange: nothing beyond the long folder.

    // Act.
    renderGallery({ sheets: longFolder() });

    // Assert: the folder's first character is drawn, its last is not, and far fewer than all three hundred are.
    const shown = shownCharacters();
    expect([ shown.includes('$npc-000'), shown.includes('$npc-299'), shown.length < 100 ])
      .toStrictEqual([ true, false, true ]);
  });

  it('opens on the character already chosen, however far down the folder it is', () =>
  {
    // Arrange: a character near the end of the long folder already chosen.

    // Act.
    renderGallery({ sheets: longFolder(), characterName: '$npc-250' });

    // Assert: it is drawn and marked, and the top of the folder is not drawn at all.
    expect([ screen.getByRole('button', { name: '$npc-250' }).getAttribute('aria-pressed'), shownCharacters().includes('$npc-000') ])
      .toStrictEqual([ 'true', false ]);
  });

  it('starts again from the top after a search that matched nothing', () =>
  {
    // Arrange: opened far down the long folder, then searched for something no sheet is named.
    renderGallery({ sheets: longFolder(), characterName: '$npc-250' });
    fireEvent.change(screen.getByLabelText('Find a character'), { target: { value: 'zzz' } });

    // Act: a search every sheet matches.
    fireEvent.change(screen.getByLabelText('Find a character'), { target: { value: 'npc' } });

    // Assert.
    expect(shownCharacters().includes('$npc-000'))
      .toBe(true);
  });

  it('loads its sheets through a cache of its own, which goes when it does', async () =>
  {
    // Arrange: a server that counts what it is asked for, and a gallery opened over it once and folded away.
    const loadImage = vi.fn(async () => null);
    const environment = { api: { loadImage } as unknown as MapEditorApi, headers: new PluginHeaderStore() };
    const gallery = <CharacterGallery sheets={[ '$Hero' ]} characterName={''} characterIndex={0} onPick={() => undefined} onClose={() => undefined}/>;
    const first = render(<EditorEnvironmentProvider environment={environment}>{gallery}</EditorEnvironmentProvider>);
    await act(async () =>
    {
      await Promise.resolve();
    });
    first.unmount();

    // Act: open it again over the same server.
    render(<EditorEnvironmentProvider environment={environment}>{gallery}</EditorEnvironmentProvider>);
    await act(async () =>
    {
      await Promise.resolve();
    });

    // Assert: the sheet is fetched afresh, where the window's shared cache would have kept it from the first time.
    expect(loadImage.mock.calls)
      .toStrictEqual([ [ 'characters', '$Hero' ], [ 'characters', '$Hero' ] ]);
  });

  it('starts a narrowed search again from its top', () =>
  {
    // Arrange: opened far down the long folder, on a character near its end.
    renderGallery({ sheets: longFolder(), characterName: '$npc-250' });

    // Act: narrow to the first hundred sheets, every one of them above where the gallery was scrolled.
    fireEvent.change(screen.getByLabelText('Find a character'), { target: { value: 'npc-0' } });

    // Assert.
    expect(shownCharacters().includes('$npc-000'))
      .toBe(true);
  });
});
