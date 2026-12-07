/**
 * The database max level from which J-LevelMaster stops reading an actor's own: at this or above, every actor uses
 * the Level board's default max level instead.
 */
const OWN_MAX_LEVEL_LIMIT = 99;

/**
 * J-LevelMaster's level rules for one actor, as the Actors board shows them. The board never writes an actor's
 * stored max level; it reads it to know which max level the game will actually use.
 */
class ActorLevels
{
  /**
   * Determines whether the game holds an actor to the max level stored on the actor itself, which happens only when
   * it is under 99, a value only RPG Maker itself can set.
   * @param {number} storedMaxLevel The max level stored on the actor.
   * @returns {boolean} True when the actor's own max level applies, rather than the default.
   */
  static usesOwnMaxLevel(storedMaxLevel: number): boolean
  {
    return storedMaxLevel < OWN_MAX_LEVEL_LIMIT;
  }

  /**
   * The max level the game holds an actor to before anything raises it: its own when under 99, otherwise the Level
   * board's default max level.
   * @param {number} storedMaxLevel The max level stored on the actor.
   * @param {number} defaultBeyondMaxLevel The Level board's default max level.
   * @returns {number} The max level the game uses.
   */
  static maxLevel(storedMaxLevel: number, defaultBeyondMaxLevel: number): number
  {
    return ActorLevels.usesOwnMaxLevel(storedMaxLevel)
      ? storedMaxLevel
      : defaultBeyondMaxLevel;
  }
}

export { ActorLevels };
