import { describe, expect, it } from 'vitest';
import { ActorLevels } from '@services/actors/ActorLevels.ts';

/**
 * The Actors board bounds an actor's starting level by the max level the game will really use, and shows that max
 * level on the actor's card. J-LevelMaster reads the actor's own stored max level only when it is under 99, and uses
 * the Level board's default max level otherwise. `ActorLevels` owes the board exactly that rule, with the edge at 99
 * on the right side, since every actor RPG Maker creates stores 99.
 */
describe('ActorLevels.usesOwnMaxLevel', () =>
{
  it('uses the actor\'s own max level when it is under 99', () =>
  {
    // Arrange
    const storedMaxLevel = 98;

    // Act
    const usesOwn = ActorLevels.usesOwnMaxLevel(storedMaxLevel);

    // Assert
    expect(usesOwn)
      .toBe(true);
  });

  it('uses the default max level from 99 up', () =>
  {
    // Arrange
    const storedMaxLevel = 99;

    // Act
    const usesOwn = ActorLevels.usesOwnMaxLevel(storedMaxLevel);

    // Assert
    expect(usesOwn)
      .toBe(false);
  });
});

describe('ActorLevels.maxLevel', () =>
{
  it('gives the actor\'s own max level when it is under 99', () =>
  {
    // Arrange
    const storedMaxLevel = 50;

    // Act
    const maxLevel = ActorLevels.maxLevel(storedMaxLevel, 255);

    // Assert
    expect(maxLevel)
      .toBe(50);
  });

  it('gives the default max level when the actor stores 99', () =>
  {
    // Arrange
    const storedMaxLevel = 99;

    // Act
    const maxLevel = ActorLevels.maxLevel(storedMaxLevel, 255);

    // Assert
    expect(maxLevel)
      .toBe(255);
  });
});
