import type { NamedRow } from '../../core/commandList/databaseNames.ts';
import { missingEventLabel, type CharacterChoice } from '../../core/commandList/mapEventChoices.ts';
import type { MessageCodeSources } from '../../core/modules/PluginModule.ts';

/**
 * One target the Bubble over picker offers or shows: what goes between the brackets of the message's code, and the words
 * the author knows it by.
 */
type BubbleChoice = {
  readonly target: string;
  readonly label: string;
};

/**
 * What the Bubble over picker shows for one message: every choice it offers, and the one the message holds now, which
 * is always one of them.
 */
type BubblePicks = {
  readonly choices: readonly BubbleChoice[];
  readonly chosen: BubbleChoice;
};

/**
 * The code that floats a message over someone, as the game finds it: the first one in a line, its brackets holding the
 * target. The game reads each line on its own, so a code never runs across a line break.
 */
const POP_CODE = /\\pop\[([^\]\n]*)\]/i;

/**
 * Every such code in a message, for taking them all out.
 */
const EVERY_POP_CODE = /\\pop\[([^\]\n]*)\]/gi;

/**
 * The message floating over nobody, which is how the game shows it without a code.
 */
const NO_BUBBLE: BubbleChoice = { target: '', label: 'No bubble' };

/**
 * The player, and the event running the message, the two targets named rather than counted.
 */
const PLAYER: BubbleChoice = { target: 'player', label: 'Player' };
const THIS_EVENT: BubbleChoice = { target: 'self', label: 'This Event' };

/**
 * What the picker offers first, wherever the message is: no bubble, then the player and the event running the message
 * in the order the map's other character pickers list them.
 */
const FIXED_CHOICES: readonly BubbleChoice[] = [ NO_BUBBLE, PLAYER, THIS_EVENT ];

/**
 * The letters the counted targets start with: an event by id, an actor by id, and a follower by place in line.
 */
const EVENT_LETTER = 'e';
const ACTOR_LETTER = 'a';
const FOLLOWER_LETTER = 'f';

/**
 * What a counted target counts to when what follows its letter is not a counting number; no row or place in line is
 * numbered zero, so zero names nothing.
 */
const NO_ORDINAL = 0;

/**
 * Reads who a message floats over, the way the game does: each line gives up the first code in it, and the first of those
 * holding anything at all names the target, so a code on a later line names it only when every one before it was empty.
 * @param {string} text The message, its lines joined with line breaks.
 * @returns {string} The target exactly as written between the brackets; empty when the message floats over nobody.
 */
const messageBubbleTarget = (text: string): string =>
{
  const named = text.split('\n')
    .map(line => POP_CODE.exec(line))
    .map(match => (match === null ? '' : match[1]))
    .find(target => target !== '');
  return named ?? '';
};

/**
 * Rewrites who a message floats over. A target takes the place of the first code, wherever the author put it, so the rest
 * of the text stays exactly as written, or leads the first line of a message without one. No target takes every code
 * out, since any one left behind could still name somebody.
 * @param {string} text The message, its lines joined with line breaks.
 * @param {string} target The target, or empty for no bubble.
 * @returns {string} The message with its code rewritten.
 */
const withBubbleTarget = (text: string, target: string): string =>
{
  if (target === '')
  {
    return text.replace(EVERY_POP_CODE, '');
  }

  // the code is handed over whole, so nothing in a target is ever read as a replacement pattern.
  const code = `\\pop[${target}]`;
  return POP_CODE.test(text)
    ? text.replace(POP_CODE, () => code)
    : `${code}${text}`;
};

/**
 * Reads the number a counted target counts to, as the game does: all of what follows its letter, as a whole number from
 * one, so "e013" counts to 13.
 * @param {string} target The target, trimmed and lower-cased.
 * @returns {number} The number; zero when what follows the letter is not a counting number.
 */
const ordinalOf = (target: string): number =>
{
  const parsed = Number(target.slice(1));
  return Number.isInteger(parsed) && parsed >= 1
    ? parsed
    : NO_ORDINAL;
};

/**
 * Writes a target the way the picker's choices hold it, so one typed by hand finds its choice: trimmed and lower-cased,
 * as the game reads it, and a counted one with its number written plainly, so "E013" is the choice for event 13.
 * @param {string} target The target as written.
 * @returns {string} The target as the choices hold it.
 */
const canonicalTarget = (target: string): string =>
{
  const normalized = target.trim()
    .toLowerCase();
  const letter = normalized.charAt(0);
  const ordinal = ordinalOf(normalized);
  const counted = [ EVENT_LETTER, ACTOR_LETTER, FOLLOWER_LETTER ].includes(letter) && ordinal !== NO_ORDINAL;
  return counted
    ? `${letter}${ordinal}`
    : normalized;
};

/**
 * Names an actor the picker offers: by name, or by id for one whose name is blank.
 * @param {NamedRow} actor The actor.
 * @returns {BubbleChoice} The choice.
 */
const actorChoice = (actor: NamedRow): BubbleChoice =>
{
  return {
    target: `${ACTOR_LETTER}${actor.id}`,
    label: actor.name === '' ? `Actor #${actor.id}` : actor.name,
  };
};

/**
 * Names an event the picker offers, by the label every map picker gives it.
 * @param {CharacterChoice} event The event.
 * @returns {BubbleChoice} The choice.
 */
const eventChoice = (event: CharacterChoice): BubbleChoice =>
{
  return { target: `${EVENT_LETTER}${event.id}`, label: event.label };
};

/**
 * Lists what the picker offers after its fixed choices: every actor, then every event of the map the message's list is
 * on; a list on no map, as a common event's is, offers no events.
 * @param {MessageCodeSources} sources The map's events and the actors.
 * @returns {BubbleChoice[]} The choices, in the order the picker lists them.
 */
const namedChoices = (sources: MessageCodeSources): BubbleChoice[] =>
{
  const events = sources.events === null ? [] : sources.events.map(eventChoice);
  return [ ...sources.actors.map(actorChoice), ...events ];
};

/**
 * Names a fixed point on screen, which the game reads as two numbers either side of one comma.
 * @param {string} target The target, trimmed and lower-cased, holding a comma.
 * @returns {string} Such as "Screen point (300, 240)"; empty when it is not two numbers.
 */
const pointLabel = (target: string): string =>
{
  const halves = target.split(',')
    .map(half => half.trim());

  // one comma and no more, with a number either side; Number would read an empty half as zero.
  const numbers = halves.map(Number);
  const isPoint = halves.length === 2 && halves.every(half => half !== '') && numbers.every(Number.isFinite);
  return isPoint
    ? `Screen point (${numbers[0]}, ${numbers[1]})`
    : '';
};

/**
 * Names a counted target the picker does not list: an event the map no longer holds, or any event of a list on no map,
 * an actor the database lacks, or a follower by place in line.
 * @param {string} target The target as the choices hold it.
 * @param {MessageCodeSources} sources The map's events, which decide how an event is named.
 * @returns {string} The name; empty when it is not a counted target.
 */
const countedLabel = (target: string, sources: MessageCodeSources): string =>
{
  const ordinal = ordinalOf(target);
  if (ordinal === NO_ORDINAL)
  {
    return '';
  }

  switch (target.charAt(0))
  {
    case EVENT_LETTER:
      // a common event runs on whichever map calls it, so its events are only ever known by id.
      return sources.events === null
        ? `Event #${ordinal}`
        : missingEventLabel(ordinal);
    case ACTOR_LETTER:
      return `Actor #${ordinal}`;
    case FOLLOWER_LETTER:
      return `Follower ${ordinal}`;
    default:
      return '';
  }
};

/**
 * Names a target the message holds that the picker does not list, so the picker shows it rather than quietly losing it:
 * a fixed point or a counted target in words, and anything the game cannot read as it was written.
 * @param {string} written The target as written between the brackets.
 * @param {MessageCodeSources} sources The map's events.
 * @returns {string} The name.
 */
const unlistedLabel = (written: string, sources: MessageCodeSources): string =>
{
  const target = canonicalTarget(written);
  const named = target.includes(',')
    ? pointLabel(target)
    : countedLabel(target, sources);

  // a target the game cannot read leaves the message floating over nobody, so the author sees what they wrote.
  return named === ''
    ? `${written.trim()} (unknown)`
    : named;
};

/**
 * Works out what the Bubble over picker shows for a message: every choice it offers, and the one the message holds. A
 * target written by hand that no choice holds, such as a follower, a point on screen or an event since deleted, still
 * shows and leads the actors, so opening the message never loses it; it is rewritten only when another is picked.
 * @param {MessageCodeSources} sources The map's events and the actors.
 * @param {string} written The target the message holds, as written; empty for no bubble.
 * @returns {BubblePicks} The choices, and the one the message holds.
 */
const bubblePicks = (sources: MessageCodeSources, written: string): BubblePicks =>
{
  const named = namedChoices(sources);
  const listed = [ ...FIXED_CHOICES, ...named ];
  const target = canonicalTarget(written);
  const found = listed.find(choice => choice.target === target);
  if (found !== undefined)
  {
    return { choices: listed, chosen: found };
  }

  // the target stays exactly as written, so picking it again writes back what was there.
  const kept: BubbleChoice = { target: written, label: unlistedLabel(written, sources) };
  return { choices: [ ...FIXED_CHOICES, kept, ...named ], chosen: kept };
};

/**
 * Words the message preview's chip for a bubble's code: who the message floats over, named as the picker names them.
 * @param {string} code The code's name, upper-cased.
 * @param {string | null} argument What its brackets hold.
 * @param {MessageCodeSources} sources The map's events and the actors.
 * @returns {string | null} Such as "Bubble over Jerald"; null for any other code.
 */
const describeBubble = (code: string, argument: string | null, sources: MessageCodeSources): string | null =>
{
  if (code !== 'POP')
  {
    return null;
  }

  const { chosen } = bubblePicks(sources, argument ?? '');
  return chosen.target === ''
    ? NO_BUBBLE.label
    : `Bubble over ${chosen.label}`;
};

export { bubblePicks, describeBubble, messageBubbleTarget, withBubbleTarget };
export type { BubbleChoice, BubblePicks };
