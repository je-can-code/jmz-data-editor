/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { SaveButtons } from '../../../src/mapEditor/views/SaveButtons.tsx';

/*
 * A window's save buttons owe the author a Save that can be pressed only with something to save, and a Save and close
 * that can be pressed whenever no save is under way, since with nothing unsaved it simply closes; both rest while a save
 * is under way. Save and close appears only where the window has a way to close. Pressing it leaves the focus where it
 * was, so a box still being typed in hands its value over inside the press, where Save and close can see it refused (see
 * saveThenClose). Hovering either button says what it would do.
 */
describe('SaveButtons', () =>
{
  /**
   * Draws the buttons for one save state, reads something off each, Save first, and takes them away again.
   * @param {object} state Whether anything is unsaved, whether a save is under way, and the key that saves, if any.
   * @param {(button: HTMLElement) => T} read What to read off a button.
   * @returns {T[]} What was read, Save first.
   */
  const readButtons = <T, >(state: { dirty: boolean; saving: boolean; shortcut?: string }, read: (button: HTMLElement) => T): T[] =>
  {
    const { unmount } = render(<SaveButtons {...state} onSave={vi.fn()} onSaveAndClose={vi.fn()}/>);
    const found = [ 'Save', 'Save and close' ].map(name => read(screen.getByRole('button', { name })));
    unmount();
    return found;
  };

  it('lets Save be pressed only with something to save, and Save and close whenever no save is under way', () =>
  {
    // Arrange: nothing unsaved, something unsaved, and a save under way.
    const states = [ { dirty: false, saving: false }, { dirty: true, saving: false }, { dirty: true, saving: true } ];

    // Act.
    const pressable = states.map(state => readButtons(state, button => (button as HTMLButtonElement).disabled === false));

    // Assert.
    expect(pressable)
      .toStrictEqual([ [ false, true ], [ true, true ], [ false, false ] ]);
  });

  it('says on hover what each would do: save, naming its key where one saves, or close with nothing to save', () =>
  {
    // Arrange: something unsaved with a key that saves, then without one, then nothing unsaved. The hover words label
    // the box around each button.
    const states = [ { dirty: true, saving: false, shortcut: 'Ctrl+S' }, { dirty: true, saving: false }, { dirty: false, saving: false, shortcut: 'Ctrl+S' } ];

    // Act.
    const titles = states.map(state => readButtons(state, button => button.parentElement?.getAttribute('aria-label')));

    // Assert.
    expect(titles)
      .toStrictEqual([ [ 'Save (Ctrl+S)', 'Save and close' ], [ 'Save', 'Save and close' ], [ 'Nothing to save', 'Close' ] ]);
  });

  it('hands each press to what that button does', () =>
  {
    // Arrange.
    const onSave = vi.fn();
    const onSaveAndClose = vi.fn();
    render(<SaveButtons dirty saving={false} onSave={onSave} onSaveAndClose={onSaveAndClose}/>);

    // Act.
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and close' }));

    // Assert.
    expect([ onSave.mock.calls.length, onSaveAndClose.mock.calls.length ])
      .toStrictEqual([ 1, 2 ]);
  });

  it('offers no Save and close where the window has no way to close', () =>
  {
    // Arrange: nothing beyond the render.

    // Act.
    render(<SaveButtons dirty saving={false} onSave={vi.fn()}/>);

    // Assert.
    expect([ screen.queryByRole('button', { name: 'Save' }) !== null, screen.queryByRole('button', { name: 'Save and close' }) ])
      .toStrictEqual([ true, null ]);
  });

  it('leaves the focus where it was when Save and close is pressed, though not when Save is', () =>
  {
    // Arrange.
    render(<SaveButtons dirty saving={false} onSave={vi.fn()} onSaveAndClose={vi.fn()}/>);

    // Act: a press answers false once something prevented its default, which is what moves the focus.
    const moved = [ 'Save and close', 'Save' ].map(name => fireEvent.mouseDown(screen.getByRole('button', { name })));

    // Assert.
    expect(moved)
      .toStrictEqual([ false, true ]);
  });
});
