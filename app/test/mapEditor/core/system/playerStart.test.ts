import { describe, expect, it, vi } from 'vitest';
import {
  NO_START,
  PlayerStartStore,
  sameStart,
  startCellOn,
  startImage,
  type PlayerStart,
} from '../../../../src/mapEditor/core/system/playerStart.ts';

/*
 * The start marker shows where a new game puts the party, and the party's leader standing there, so the author can see it
 * on the map. A start not read yet sits on map 0, which no map has, so it marks nothing anywhere. It shows only on the
 * map the game starts on. The leader is drawn as the engine draws the player on a new game: facing down, in the middle
 * frame of its walk, cut from its sheet the way an event's picture is. A party with nobody in it has no leader, so only
 * the badge is drawn.
 *
 * Every map view in a window draws from one store. The store tells its listeners only when the start really moved or the
 * leader really changed. That matters because the start is read again after every change to the game's settings or
 * actors, by anyone. Without that check, renaming a switch would redraw every map in every window.
 */
describe('playerStart', () =>
{
  /**
   * A start on map 476, on 17, 20, led by a big-sheet character.
   */
  const JERALD_START: PlayerStart = { mapId: 476, x: 17, y: 20, characterName: '$Jerald', characterIndex: 0 };

  describe('sameStart', () =>
  {
    it('calls two starts the same when every part of them matches', () =>
    {
      // Arrange: a copy, not the same object.
      const copy = { ...JERALD_START };

      // Act.
      const same = sameStart(JERALD_START, copy);

      // Assert.
      expect(same)
        .toBe(true);
    });

    it('calls two starts different when any one part differs', () =>
    {
      // Arrange: one start per part, each differing from Jerald's in that part alone.
      const others: PlayerStart[] = [
        { ...JERALD_START, mapId: 477 },
        { ...JERALD_START, x: 18 },
        { ...JERALD_START, y: 21 },
        { ...JERALD_START, characterName: '$Rupert' },
        { ...JERALD_START, characterIndex: 1 },
      ];

      // Act.
      const same = others.map(other => sameStart(JERALD_START, other));

      // Assert.
      expect(same)
        .toStrictEqual([ false, false, false, false, false ]);
    });
  });

  describe('startCellOn', () =>
  {
    it('finds the start\'s tile on the map the game starts on', () =>
    {
      // Arrange: Jerald's start, on map 476.

      // Act.
      const cell = startCellOn(JERALD_START, 476);

      // Assert.
      expect(cell)
        .toStrictEqual({ x: 17, y: 20 });
    });

    it('finds no tile on any other map', () =>
    {
      // Arrange: Jerald's start, on map 476.

      // Act: the maps either side of it.
      const cells = [ startCellOn(JERALD_START, 475), startCellOn(JERALD_START, 477) ];

      // Assert.
      expect(cells)
        .toStrictEqual([ null, null ]);
    });

    it('finds no tile for a start not read yet, even when asked about map 0', () =>
    {
      // Arrange: the start before anything is read, which sits on map 0.

      // Act.
      const cell = startCellOn(NO_START, 0);

      // Assert.
      expect(cell)
        .toBeNull();
    });
  });

  describe('startImage', () =>
  {
    it('draws the leader facing down in the middle frame of its walk, cut from its character', () =>
    {
      // Arrange: a leader drawn from the third character on a normal sheet.
      const start = { ...JERALD_START, characterName: 'Actor1', characterIndex: 2 };

      // Act.
      const image = startImage(start);

      // Assert.
      expect(image)
        .toStrictEqual({ tileId: 0, characterName: 'Actor1', characterIndex: 2, direction: 2, pattern: 1 });
    });

    it('draws nothing for a party with no leader', () =>
    {
      // Arrange: a start whose party seats nobody.
      const start = { ...JERALD_START, characterName: '' };

      // Act.
      const image = startImage(start);

      // Assert.
      expect(image)
        .toBeNull();
    });
  });

  describe('PlayerStartStore', () =>
  {
    it('holds no start until one is read', () =>
    {
      // Arrange: a store as a window makes it.
      const store = new PlayerStartStore();

      // Act.
      const start = store.start();

      // Assert.
      expect(start)
        .toBe(NO_START);
    });

    it('takes a new start and tells every listener once', () =>
    {
      // Arrange: two listeners.
      const store = new PlayerStartStore();
      const first = vi.fn();
      const second = vi.fn();
      store.subscribe(first);
      store.subscribe(second);

      // Act.
      store.setStart(JERALD_START);

      // Assert.
      expect([ store.start(), first.mock.calls.length, second.mock.calls.length ])
        .toStrictEqual([ JERALD_START, 1, 1 ]);
    });

    it('tells nobody when the start read again is the same', () =>
    {
      // Arrange: a store already holding Jerald's start.
      const store = new PlayerStartStore();
      store.setStart(JERALD_START);
      const listener = vi.fn();
      store.subscribe(listener);

      // Act: the same start, read again as a fresh copy.
      const copy = { ...JERALD_START };
      store.setStart(copy);

      // Assert: the store keeps the very start it already held.
      expect([ listener.mock.calls.length, store.start() === JERALD_START ])
        .toStrictEqual([ 0, true ]);
    });

    it('stops telling a listener once it stops listening, and keeps telling the rest', () =>
    {
      // Arrange: two listeners, the first of which stops.
      const store = new PlayerStartStore();
      const leaving = vi.fn();
      const staying = vi.fn();
      const stop = store.subscribe(leaving);
      store.subscribe(staying);
      stop();

      // Act.
      store.setStart(JERALD_START);

      // Assert.
      expect([ leaving.mock.calls.length, staying.mock.calls.length ])
        .toStrictEqual([ 0, 1 ]);
    });
  });
});
