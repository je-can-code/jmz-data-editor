/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MessageCodeSources } from '../../../../src/mapEditor/core/modules/PluginModule.ts';
import { BubbleOverPicker } from '../../../../src/mapEditor/modules/bubbles/BubbleOverPicker.tsx';

/*
 * The Bubble over picker is how an author floats a message over somebody without typing the code for it: one list of no
 * bubble, the player, the event running the message, every actor by name and every event of the map by its label. It
 * shows who the message floats over now, a target written by hand that it does not list included, and a pick hands back
 * the message's text with the code rewritten, or taken out for no bubble.
 */
describe('BubbleOverPicker', () =>
{
  /**
   * What the message can name: two actors, and a gate guard as event 3.
   */
  const SOURCES: MessageCodeSources = {
    events: [ { id: 3, label: '003 (02,00) - Gate Guard' } ],
    actors: [ { id: 1, name: 'Jerald' }, { id: 2, name: 'Rupert' } ],
  };

  /**
   * Renders the picker over a message.
   * @param {string} text The message.
   * @returns {{ onText: ReturnType<typeof vi.fn> }} What a new text is handed to.
   */
  const renderPicker = (text: string) =>
  {
    const onText = vi.fn();
    render(<BubbleOverPicker text={text} onText={onText} sources={SOURCES}/>);
    return { onText };
  };

  /**
   * Reads what the picker shows.
   * @returns {string} The shown label.
   */
  const shown = (): string => (screen.getByLabelText('Bubble over') as HTMLInputElement).value;

  it('lists no bubble, the player, this event, every actor, then every event of the map', () =>
  {
    // Arrange.
    renderPicker('Hello');

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Bubble over'));

    // Assert.
    expect(screen.getAllByRole('option').map(option => option.textContent))
      .toStrictEqual([ 'No bubble', 'Player', 'This Event', 'Jerald', 'Rupert', '003 (02,00) - Gate Guard' ]);
  });

  it('shows who the message floats over now, by name', () =>
  {
    // Arrange: nothing beyond a message floating over Rupert.

    // Act.
    renderPicker('\\pop[a2]Hello');

    // Assert.
    expect(shown())
      .toBe('Rupert');
  });

  it('hands back the text with the code for who is picked', () =>
  {
    // Arrange.
    const { onText } = renderPicker('\\pop[a2]Hello');
    fireEvent.mouseDown(screen.getByLabelText('Bubble over'));

    // Act.
    fireEvent.click(screen.getByRole('option', { name: /Gate Guard/u }));

    // Assert.
    expect(onText.mock.calls)
      .toStrictEqual([ [ '\\pop[e3]Hello' ] ]);
  });

  it('hands back the text without its code for no bubble', () =>
  {
    // Arrange.
    const { onText } = renderPicker('\\pop[a2]Hello');
    fireEvent.mouseDown(screen.getByLabelText('Bubble over'));

    // Act.
    fireEvent.click(screen.getByRole('option', { name: 'No bubble' }));

    // Assert.
    expect(onText.mock.calls)
      .toStrictEqual([ [ 'Hello' ] ]);
  });

  it('shows a target written by hand that it does not list, by name, and lists it too', () =>
  {
    // Arrange: a message floating over the second follower, as shown before the list opens.
    renderPicker('\\pop[f2]Hello');
    const shownClosed = shown();

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Bubble over'));

    // Assert.
    expect([ shownClosed, screen.getAllByRole('option').map(option => option.textContent)[3] ])
      .toStrictEqual([ 'Follower 2', 'Follower 2' ]);
  });
});
