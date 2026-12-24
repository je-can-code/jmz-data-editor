import { describe, expect, it } from 'vitest';
import type { MessageCodeSources } from '../../../../src/mapEditor/core/modules/PluginModule.ts';
import { bubblePicks, describeBubble, messageBubbleTarget, withBubbleTarget } from '../../../../src/mapEditor/modules/bubbles/bubbleTargets.ts';

/*
 * J-Message-Bubbles floats a message over whoever a code in its text names, and the Bubble over picker writes that code
 * so the author never types it. The picker owes the author the game's own reading of the text: each line gives up only
 * the first code in it, the first of those holding anything names the target, and a code never runs across a line
 * break. A pick replaces the first code where the author put it, leaving the rest of the text exactly as written, or
 * leads the first line of a message without one; no bubble takes every code out.
 *
 * The picker offers no bubble, the player, the event running the message, every actor by name, and every event of the
 * map the message's list is on, by the label every map picker gives it; a list on no map, as a common event's is, offers
 * no events. A target typed by hand finds its choice however the game would read it, spaced, cased or padded, and one
 * the list does not hold (a follower, a point on screen, an event since deleted) still shows, in words, so opening the
 * message never loses it. The preview's chip names the target the same way.
 */

/**
 * What a message on a map can name: three actors and one blank-named actor 13, and a gate guard and a driller as events
 * 3 and 13, so an actor and an event share every id but one, and event 3 sits beside event 13.
 */
const ON_A_MAP: MessageCodeSources = {
  events: [
    { id: 3, label: '003 (02,00) - Gate Guard' },
    { id: 13, label: '013 (05,04) - driller' },
  ],
  actors: [
    { id: 1, name: 'Jerald' },
    { id: 2, name: 'Rupert' },
    { id: 3, name: 'Yelena' },
    { id: 13, name: '' },
  ],
};

/**
 * What a message on no map can name, as a common event's can: the same actors, and no events.
 */
const ON_NO_MAP: MessageCodeSources = { ...ON_A_MAP, events: null };

/**
 * The targets the picker offers, in order.
 * @param {MessageCodeSources} sources What the message can name.
 * @param {string} written The target the message holds.
 * @returns {string[]} The targets.
 */
const offeredTargets = (sources: MessageCodeSources, written: string): string[] =>
{
  return bubblePicks(sources, written).choices.map(choice => choice.target);
};

/**
 * What the picker shows for a target the message holds.
 * @param {MessageCodeSources} sources What the message can name.
 * @param {string} written The target the message holds.
 * @returns {string} The label shown.
 */
const shownFor = (sources: MessageCodeSources, written: string): string =>
{
  return bubblePicks(sources, written).chosen.label;
};

describe('messageBubbleTarget', () =>
{
  it('reads no target from a message without a code', () =>
  {
    // Arrange: a message without a code, beside one with.
    const texts = [ 'Hello\nthere', '\\pop[a1]Hello\nthere' ];

    // Act.
    const targets = texts.map(messageBubbleTarget);

    // Assert.
    expect(targets)
      .toStrictEqual([ '', 'a1' ]);
  });

  it('reads the target exactly as written, wherever the line puts its code and however the code is cased', () =>
  {
    // Arrange: a code part way along its line.
    const text = 'MY \\Pop[E013]CURRENT FUNCTIONS PERMIT FLUXING.';

    // Act.
    const target = messageBubbleTarget(text);

    // Assert.
    expect(target)
      .toBe('E013');
  });

  it('reads a later line\'s code only when every one before it was empty', () =>
  {
    // Arrange.
    const text = '\\pop[]Hello\nthere \\pop[a2]\n\\pop[e5]friend';

    // Act.
    const target = messageBubbleTarget(text);

    // Assert.
    expect(target)
      .toBe('a2');
  });

  it('reads only the first code of each line, as the game lifts no other', () =>
  {
    // Arrange: an empty code leads the first line, so the event behind it on that line is never read.
    const text = 'Hi \\pop[] there \\pop[e5]\n\\pop[a2]friend';

    // Act.
    const target = messageBubbleTarget(text);

    // Assert.
    expect(target)
      .toBe('a2');
  });
});

describe('withBubbleTarget', () =>
{
  it('takes every code out for no bubble', () =>
  {
    // Arrange.
    const text = '\\pop[a1]Hi \\pop[e5]\nthere \\POP[]';

    // Act.
    const written = withBubbleTarget(text, '');

    // Assert.
    expect(written)
      .toBe('Hi \nthere ');
  });

  it('replaces the first code where the author put it, leaving the rest as written', () =>
  {
    // Arrange: a code part way along the first line, and another on the next.
    const text = 'MY \\pop[e4]CURRENT\n\\pop[a2]NEXT';

    // Act.
    const written = withBubbleTarget(text, 'a1');

    // Assert.
    expect(written)
      .toBe('MY \\pop[a1]CURRENT\n\\pop[a2]NEXT');
  });

  it('leads the first line of a message without a code', () =>
  {
    // Arrange: brackets broken across two lines are no code at all.
    const texts = [ 'Hello\nthere', '\\pop[a1\n]Hello' ];

    // Act.
    const written = texts.map(text => withBubbleTarget(text, 'self'));

    // Assert.
    expect(written)
      .toStrictEqual([ '\\pop[self]Hello\nthere', '\\pop[self]\\pop[a1\n]Hello' ]);
  });

  it('writes a target exactly as given, never reading it as a replacement pattern', () =>
  {
    // Arrange: a target written by hand that a replacement would read as "the code it replaces".
    const text = '\\pop[a1]Hello';

    // Act.
    const written = withBubbleTarget(text, '$&');

    // Assert.
    expect(written)
      .toBe('\\pop[$&]Hello');
  });
});

describe('bubblePicks', () =>
{
  it('offers no bubble, the player, this event, every actor, then every event of the map, holding no bubble without a code', () =>
  {
    // Arrange: nothing beyond a message on a map without a code.

    // Act.
    const picks = bubblePicks(ON_A_MAP, '');

    // Assert: a blank-named actor is named by id.
    expect([ picks.choices.map(choice => choice.label), picks.choices.map(choice => choice.target), picks.chosen.label ])
      .toStrictEqual([
        [ 'No bubble', 'Player', 'This Event', 'Jerald', 'Rupert', 'Yelena', 'Actor #13', '003 (02,00) - Gate Guard', '013 (05,04) - driller' ],
        [ '', 'player', 'self', 'a1', 'a2', 'a3', 'a13', 'e3', 'e13' ],
        'No bubble',
      ]);
  });

  it('offers no events for a message on no map', () =>
  {
    // Arrange: nothing beyond a message on no map.

    // Act.
    const targets = offeredTargets(ON_NO_MAP, '');

    // Assert.
    expect(targets)
      .toStrictEqual([ '', 'player', 'self', 'a1', 'a2', 'a3', 'a13' ]);
  });

  it('finds the choice a target typed by hand names, however it is spaced, cased or padded', () =>
  {
    // Arrange: actor 3 beside event 3, and event 13 beside both event 3 and actor 13.
    const written = [ ' Self ', 'PLAYER', 'E013', 'a3', 'e3', '   ' ];

    // Act.
    const picks = written.map(target => bubblePicks(ON_A_MAP, target));

    // Assert: each choice shown is one of those offered, so the list marks it.
    expect([ picks.map(pick => pick.chosen.label), picks.map(pick => pick.choices.includes(pick.chosen)) ])
      .toStrictEqual([
        [ 'This Event', 'Player', '013 (05,04) - driller', 'Yelena', '003 (02,00) - Gate Guard', 'No bubble' ],
        [ true, true, true, true, true, true ],
      ]);
  });

  it('keeps a target the list does not hold, leading the actors and exactly as written, so opening the message never loses it', () =>
  {
    // Arrange: nothing beyond a message floating over the second follower.

    // Act.
    const picks = bubblePicks(ON_A_MAP, 'F2');

    // Assert.
    expect([ picks.choices.map(choice => choice.target), picks.chosen.label, picks.choices[3] === picks.chosen ])
      .toStrictEqual([ [ '', 'player', 'self', 'F2', 'a1', 'a2', 'a3', 'a13', 'e3', 'e13' ], 'Follower 2', true ]);
  });

  it('says so of an event the map no longer holds', () =>
  {
    // Arrange: nothing beyond a message naming event 45, which the map lacks.

    // Act.
    const shown = shownFor(ON_A_MAP, 'e45');

    // Assert.
    expect(shown)
      .toBe('045 (not on this map)');
  });

  it('names an event of a list on no map by id', () =>
  {
    // Arrange: nothing beyond a message on no map naming event 13.

    // Act.
    const shown = shownFor(ON_NO_MAP, 'E013');

    // Assert.
    expect(shown)
      .toBe('Event #13');
  });

  it('names an actor the database lacks by id', () =>
  {
    // Arrange: nothing beyond a message naming actor 9.

    // Act.
    const shown = shownFor(ON_A_MAP, 'a9');

    // Assert.
    expect(shown)
      .toBe('Actor #9');
  });

  it('names a point on screen', () =>
  {
    // Arrange: nothing beyond a message floating over a fixed point, spaced as typed by hand.

    // Act.
    const shown = shownFor(ON_A_MAP, ' 300, 240 ');

    // Assert.
    expect(shown)
      .toBe('Screen point (300, 240)');
  });

  it('shows a point the game cannot read as written', () =>
  {
    // Arrange: three numbers, a pair missing its second, and a pair whose first is no number.
    const written = [ '1,2,3', '300,', 'x,5' ];

    // Act.
    const shown = written.map(target => shownFor(ON_A_MAP, target));

    // Assert.
    expect(shown)
      .toStrictEqual([ '1,2,3 (unknown)', '300, (unknown)', 'x,5 (unknown)' ]);
  });

  it('shows a target counting to no row as written', () =>
  {
    // Arrange: an event counted to zero, one counted to a fraction, and a letter followed by no number at all.
    const written = [ 'e0', 'e1.5', 'zz' ];

    // Act.
    const shown = written.map(target => shownFor(ON_A_MAP, target));

    // Assert.
    expect(shown)
      .toStrictEqual([ 'e0 (unknown)', 'e1.5 (unknown)', 'zz (unknown)' ]);
  });

  it('shows a target counted by a letter the game does not count by as written', () =>
  {
    // Arrange: nothing beyond a message naming "z5".

    // Act.
    const shown = shownFor(ON_A_MAP, 'z5');

    // Assert.
    expect(shown)
      .toBe('z5 (unknown)');
  });
});

describe('describeBubble', () =>
{
  it('names who the message floats over as the picker does', () =>
  {
    // Arrange: an actor, an event of the map, and a follower the list does not hold.
    const targets = [ 'a1', 'e13', 'f2' ];

    // Act.
    const words = targets.map(target => describeBubble('POP', target, ON_A_MAP));

    // Assert.
    expect(words)
      .toStrictEqual([ 'Bubble over Jerald', 'Bubble over 013 (05,04) - driller', 'Bubble over Follower 2' ]);
  });

  it('says no bubble for a code naming nobody', () =>
  {
    // Arrange: empty brackets, and a code without any.
    const argumentsGiven = [ '', null ];

    // Act.
    const words = argumentsGiven.map(argument => describeBubble('POP', argument, ON_A_MAP));

    // Assert.
    expect(words)
      .toStrictEqual([ 'No bubble', 'No bubble' ]);
  });

  it('names no other code', () =>
  {
    // Arrange: nothing beyond a variable's code, whose argument an actor's id shares.

    // Act.
    const words = describeBubble('V', 'a1', ON_A_MAP);

    // Assert.
    expect(words)
      .toBeNull();
  });
});
