/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { CharacterChoice } from '../../../../src/mapEditor/core/commandList/mapEventChoices.ts';
import { MapCharacterPicker } from '../../../../src/mapEditor/views/commandList/MapCharacterPicker.tsx';

/*
 * The map character picker is how an author names who a command acts on without knowing a single id: one list of the
 * player, the event running the command, and every event of the map by its id, the tile it stands on and its name.
 * Typing part of a name, an id or a tile narrows the list, a click hands back the id of who was picked, and the picker
 * shows who the command names now, by name.
 */
describe('MapCharacterPicker', () =>
{
  /**
   * A map's events: a bath door and a lantern, one tile apart on the same row.
   */
  const EVENTS: readonly CharacterChoice[] = [
    { id: 1, label: '001 (03,04) - Bath door' },
    { id: 3, label: '003 (05,04) - Lantern' },
  ];

  /**
   * Renders the picker over the map's events, offering the player.
   * @param {number} value The character the command names.
   * @returns {{ onChange: ReturnType<typeof vi.fn> }} What a pick is handed to.
   */
  const renderPicker = (value: number) =>
  {
    const onChange = vi.fn();
    render(<MapCharacterPicker label={'Who moves'} value={value} offersPlayer={true} events={EVENTS} width={360} onChange={onChange}/>);
    return { onChange };
  };

  /**
   * Types into the picker's box, clicked into first, as typing in it always starts.
   * @param {string} text What is typed.
   */
  const typeInto = (text: string): void =>
  {
    const box = screen.getByLabelText('Who moves');
    act(() =>
    {
      box.focus();
    });
    fireEvent.change(box, { target: { value: text } });
  };

  /**
   * Reads each choice the open list shows.
   * @returns {(string | null)[]} The choices, in order.
   */
  const shownChoices = (): (string | null)[] => screen.getAllByRole('option').map(option => option.textContent);

  it('lists the player, this event and every event of the map', () =>
  {
    // Arrange.
    renderPicker(-1);

    // Act.
    fireEvent.mouseDown(screen.getByLabelText('Who moves'));

    // Assert.
    expect(shownChoices())
      .toStrictEqual([ 'Player', 'This Event', '001 (03,04) - Bath door', '003 (05,04) - Lantern' ]);
  });

  it('hands back the id of who is picked', () =>
  {
    // Arrange.
    const { onChange } = renderPicker(-1);
    fireEvent.mouseDown(screen.getByLabelText('Who moves'));

    // Act.
    fireEvent.click(screen.getByRole('option', { name: /Lantern/u }));

    // Assert.
    expect(onChange.mock.calls)
      .toStrictEqual([ [ 3 ] ]);
  });

  it('narrows the list to what is typed, so an event is found by part of its name', () =>
  {
    // Arrange.
    renderPicker(-1);

    // Act.
    typeInto('lant');

    // Assert.
    expect(shownChoices())
      .toStrictEqual([ '003 (05,04) - Lantern' ]);
  });

  it('finds an event by the tile it stands on, telling it from one on the same row', () =>
  {
    // Arrange: the bath door stands on row 04 too, so only the whole tile tells the two apart.
    renderPicker(-1);

    // Act.
    typeInto('05,04');

    // Assert.
    expect(shownChoices())
      .toStrictEqual([ '003 (05,04) - Lantern' ]);
  });

  it('shows who the command names now, by name', () =>
  {
    // Arrange: nothing beyond a command naming the lantern.

    // Act.
    renderPicker(3);

    // Assert.
    expect((screen.getByLabelText('Who moves') as HTMLInputElement).value)
      .toBe('003 (05,04) - Lantern');
  });
});
