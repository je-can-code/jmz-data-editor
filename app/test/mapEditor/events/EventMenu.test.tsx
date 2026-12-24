/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EventMenu, type EventMenuProps } from '../../../src/mapEditor/events/EventMenu.tsx';
import type { EventMenuRequest } from '../../../src/mapEditor/events/MapEventTools.ts';

/*
 * A still right click on the ground offers, beneath the event items, to make that tile where a new game starts and to
 * play the game from it, each under a divider of their own, so the two that start the game never sit among the edits.
 * Each shows only where it can happen: the view leaves a handler out where its item cannot work, such as a blueprint or
 * a plain browser that cannot play, and with neither there is no divider either. A click beside the map, where no tile
 * was clicked, and a click on an event offer neither. Picking either closes the menu first, then acts on the tile.
 */
describe('EventMenu', () =>
{
  /**
   * A right click on the ground at 3, 4.
   */
  const GROUND: EventMenuRequest = { x: 10, y: 10, cell: { x: 3, y: 4 }, eventId: null };

  /**
   * Opens the menu for a request, with the handlers given.
   * @param {EventMenuRequest} request Where the right click landed.
   * @param {Partial<EventMenuProps>} handlers The start's handlers, and any other prop to set.
   * @returns {{ onClose: () => void, unmount: () => void }} What closing the menu calls, and a way to take it away.
   */
  const openMenu = (request: EventMenuRequest, handlers: Partial<EventMenuProps>) =>
  {
    const onClose = vi.fn();
    const { unmount } = render(<EventMenu request={request} selectedCount={0} tools={null} stampTools={null} onClose={onClose} {...handlers}/>);
    return { onClose, unmount };
  };

  /**
   * Reads what the menu offers, in order, with a divider shown as a dash.
   * @returns {string[]} The items and the dividers.
   */
  const offered = (): string[] =>
  {
    const list = screen.getByRole('menu');
    return [ ...list.children ].map(child => (child.tagName === 'HR' ? '-' : child.textContent ?? ''));
  };

  it('offers to make the tile the start and to play from it on the ground, beneath a divider after Paste', () =>
  {
    // Arrange: both handlers.
    openMenu(GROUND, { onSetStart: vi.fn(), onPlayHere: vi.fn() });

    // Act.
    const items = offered();

    // Assert.
    expect(items)
      .toStrictEqual([ 'New event', 'PasteCtrl+V', '-', 'Set player start here', 'Playtest from here' ]);
  });

  it('offers only the start where nothing can play the game, and only playing where no start can be set', () =>
  {
    // Arrange: the start's handler alone, then playing's alone.
    const first = openMenu(GROUND, { onSetStart: vi.fn() });
    const startOnly = offered();
    first.unmount();
    openMenu(GROUND, { onPlayHere: vi.fn() });

    // Act.
    const playOnly = offered();

    // Assert.
    expect([ startOnly, playOnly ])
      .toStrictEqual([
        [ 'New event', 'PasteCtrl+V', '-', 'Set player start here' ],
        [ 'New event', 'PasteCtrl+V', '-', 'Playtest from here' ],
      ]);
  });

  it('offers neither, and no divider for them, where neither can happen', () =>
  {
    // Arrange: no handlers.
    openMenu(GROUND, {});

    // Act.
    const items = offered();

    // Assert.
    expect(items)
      .toStrictEqual([ 'New event', 'PasteCtrl+V' ]);
  });

  it('offers neither beside the map, where no tile was clicked, nor on an event', () =>
  {
    // Arrange: both handlers, a right click beside the map, then one on event 7.
    const handlers = { onSetStart: vi.fn(), onPlayHere: vi.fn() };
    const first = openMenu({ ...GROUND, cell: null }, handlers);
    const beside = offered();
    first.unmount();
    openMenu({ ...GROUND, eventId: 7 }, handlers);

    // Act.
    const onEvent = offered();

    // Assert.
    expect([ beside, onEvent ])
      .toStrictEqual([
        [ 'PasteCtrl+V' ],
        [ 'Edit eventEnter', '-', 'CutCtrl+X', 'CopyCtrl+C', 'DuplicateCtrl+D', 'DeleteDel' ],
      ]);
  });

  it('closes the menu, then makes the tile clicked the start', () =>
  {
    // Arrange: the order closing and acting happen in.
    const order: string[] = [];
    const onSetStart = vi.fn(() => order.push('start'));
    const { onClose } = openMenu(GROUND, { onSetStart, onPlayHere: vi.fn() });
    vi.mocked(onClose).mockImplementation(() => order.push('close'));

    // Act.
    screen.getByRole('menuitem', { name: 'Set player start here' })
      .click();

    // Assert.
    expect([ order, onSetStart.mock.calls ])
      .toStrictEqual([ [ 'close', 'start' ], [ [ { x: 3, y: 4 } ] ] ]);
  });

  it('closes the menu, then plays from the tile clicked', () =>
  {
    // Arrange: the order closing and acting happen in.
    const order: string[] = [];
    const onPlayHere = vi.fn(() => order.push('play'));
    const { onClose } = openMenu(GROUND, { onSetStart: vi.fn(), onPlayHere });
    vi.mocked(onClose).mockImplementation(() => order.push('close'));

    // Act.
    screen.getByRole('menuitem', { name: 'Playtest from here' })
      .click();

    // Assert.
    expect([ order, onPlayHere.mock.calls ])
      .toStrictEqual([ [ 'close', 'play' ], [ [ { x: 3, y: 4 } ] ] ]);
  });
});
