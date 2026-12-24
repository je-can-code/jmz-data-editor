import { Container, Graphics, Text } from 'pixi.js';

/**
 * What the badge says.
 */
const START_BADGE_TEXT = 'Start';

/**
 * How the badge's words are drawn, in world pixels at the game's own scale: small and bold, white on the badge.
 */
const START_BADGE_FONT = { fontFamily: 'sans-serif', fontSize: 13, fontWeight: '700', fill: 0xffffff } as const;

/**
 * The badge's colour: a green no event marker uses, so the start never reads as one of the map's events.
 */
const START_BADGE_COLOUR = 0x2e9d4f;

/**
 * The plate's size in world pixels. The words never change, so the plate is sized once for them, with room to spare for
 * the widest sans-serif face a machine might draw them in, rather than measured, which would need a canvas to hand.
 */
const START_BADGE_SIZE = { width: 46, height: 20 } as const;

/**
 * Builds the small badge that marks where a new game starts: "Start" on a rounded green plate with a dark outline, so
 * it reads over grass, water and the darkest map alike. Its origin is the middle of its bottom edge, so whoever places
 * it stands it on a point, such as just above the leader's head, and it grows upward from there when scaled.
 * @returns {Container} The badge.
 */
const buildStartBadge = (): Container =>
{
  const { width, height } = START_BADGE_SIZE;

  // the plate, its bottom edge's middle on the badge's origin.
  const plate = new Graphics()
    .roundRect(-width / 2, -height, width, height, 4)
    .fill({ color: START_BADGE_COLOUR, alpha: 0.95 })
    .stroke({ color: 0x000000, width: 1.5, alpha: 0.85 });

  // the words centred on the plate.
  const words = new Text({ text: START_BADGE_TEXT, style: START_BADGE_FONT });
  words.anchor.set(0.5, 0.5);
  words.position.set(0, -height / 2);
  const badge = new Container();
  badge.addChild(plate, words);
  return badge;
};

export { buildStartBadge, START_BADGE_SIZE, START_BADGE_TEXT };
