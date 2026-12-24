import type { RmmzEventImage } from '../model/rmmzTypes.ts';
import type { MapCell } from '../renderer/camera.ts';

/**
 * Where a new game puts the party, and how the player looks standing there: the game's start map and tile, and the
 * character of the party's leader, the first actor a new game seats, as the engine draws the player. A party of nobody
 * has no leader, whose character name is empty.
 */
type PlayerStart = {
  readonly mapId: number;
  readonly x: number;
  readonly y: number;
  readonly characterName: string;
  readonly characterIndex: number;
};

/**
 * A start not read yet, or a project with no settings to read one from: map 0 is no map, so it marks nothing.
 */
const NO_START: PlayerStart = { mapId: 0, x: 0, y: 0, characterName: '', characterIndex: 0 };

/**
 * Which way the player faces on a new game: down, as the engine's Game_Player starts.
 */
const STARTING_DIRECTION = 2;

/**
 * The column of a character's frames the player stands still in: the middle one, as the engine's characters rest.
 */
const STANDING_PATTERN = 1;

/**
 * Reports whether two starts are the same, in every part a marker draws.
 * @param {PlayerStart} left One start.
 * @param {PlayerStart} right The other.
 * @returns {boolean} True when they put the party on the same tile, looking the same way.
 */
const sameStart = (left: PlayerStart, right: PlayerStart): boolean =>
{
  return left.mapId === right.mapId
    && left.x === right.x
    && left.y === right.y
    && left.characterName === right.characterName
    && left.characterIndex === right.characterIndex;
};

/**
 * Finds the tile a new game starts on, when it is on this map.
 * @param {PlayerStart} start The start.
 * @param {number} mapId The map.
 * @returns {MapCell | null} The tile, or null when the game starts on another map, or nowhere yet.
 */
const startCellOn = (start: PlayerStart, mapId: number): MapCell | null =>
{
  return start.mapId > 0 && start.mapId === mapId
    ? { x: start.x, y: start.y }
    : null;
};

/**
 * Builds the picture the player shows on a new game: the leader's character, facing down and standing still, as a page
 * image the event drawing already knows how to cut.
 * @param {PlayerStart} start The start.
 * @returns {RmmzEventImage | null} The picture, or null when the party has no leader to draw.
 */
const startImage = (start: PlayerStart): RmmzEventImage | null =>
{
  if (start.characterName === '')
  {
    return null;
  }

  return {
    tileId: 0,
    characterName: start.characterName,
    characterIndex: start.characterIndex,
    direction: STARTING_DIRECTION,
    pattern: STANDING_PATTERN,
  };
};

/**
 * Where one window's maps mark the start: the start as last read from the project, which every map view draws from,
 * and which tells them whenever it moves. It is read when the window starts, again whenever the game's settings or its
 * actors change on disk, whoever changed them, and again once the window sets the start itself; reading the same start
 * again tells nobody anything.
 */
class PlayerStartStore
{
  #start: PlayerStart = NO_START;

  #listeners = new Set<() => void>();

  /**
   * The start as last read.
   * @returns {PlayerStart} The start, or {@link NO_START} before the first read.
   */
  start(): PlayerStart
  {
    return this.#start;
  }

  /**
   * Takes the start as read, telling whoever listens when it differs from the one before.
   * @param {PlayerStart} start The start.
   */
  setStart(start: PlayerStart): void
  {
    if (sameStart(start, this.#start))
    {
      return;
    }

    this.#start = start;
    this.#listeners.forEach(listener => listener());
  }

  /**
   * Listens for the start moving, or the leader changing.
   * @param {() => void} listener Called after each change.
   * @returns {() => void} Stops listening.
   */
  subscribe = (listener: () => void): (() => void) =>
  {
    this.#listeners.add(listener);
    return () =>
    {
      this.#listeners.delete(listener);
    };
  };
}

export { NO_START, PlayerStartStore, sameStart, startCellOn, startImage };
export type { PlayerStart };
