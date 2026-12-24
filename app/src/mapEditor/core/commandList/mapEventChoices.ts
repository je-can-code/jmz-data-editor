import type { NameLookup } from '../commands/sentence.ts';
import type { RmmzMapEvent } from '../model/rmmzTypes.ts';

/**
 * One choice a character picker offers, which is also how a row names that character: the id a command holds for it,
 * and the label the author knows it by.
 */
type CharacterChoice = {
  readonly id: number;
  readonly label: string;
};

/**
 * What naming a map's events reads of the map: its events, indexed by id with null in the slots deleted events left
 * empty, and its size, which decides how many digits its tiles are written with.
 */
type EventsOfMap = {
  readonly events: readonly (RmmzMapEvent | null)[];
  readonly width: number;
  readonly height: number;
};

/**
 * The player, as commands name it: any id below zero.
 */
const PLAYER_CHOICE: CharacterChoice = { id: -1, label: 'Player' };

/**
 * The event running the command, as commands name it: id zero.
 */
const THIS_EVENT_CHOICE: CharacterChoice = { id: 0, label: 'This Event' };

/**
 * How many digits an event's id is written with, so the ids line up down a list. Three covers the busiest map in
 * practice, whose ids run into the six hundreds; a longer id simply runs a digit wider.
 */
const ID_DIGITS = 3;

/**
 * The fewest digits a tile coordinate is written with: enough for any map under a hundred tiles on a side.
 */
const MIN_TILE_DIGITS = 2;

/**
 * Writes a whole number padded with zeros to a width, the way the labels line up their ids and tiles.
 * @param {number} value The number.
 * @param {number} digits The width.
 * @returns {string} Such as "023"; a number already wider keeps every digit.
 */
const padded = (value: number, digits: number): string =>
{
  return String(value).padStart(digits, '0');
};

/**
 * How many digits a map's tiles are written with: enough for its farthest tile and never fewer than two, so every tile
 * of one map lines up, and a map more than a hundred tiles on a side writes all of its tiles with three.
 * @param {EventsOfMap} map The map.
 * @returns {number} The digits.
 */
const tileDigits = (map: EventsOfMap): number =>
{
  // tiles count from zero, so the farthest sits one short of the map's longer side.
  const farthest = Math.max(map.width, map.height) - 1;
  return Math.max(MIN_TILE_DIGITS, String(farthest).length);
};

/**
 * Names an event the way the pickers and rows show it: its id, the tile it stands on, then its name, such as
 * "023 (05,22) - grudj boss". The tile is what tells apart events pasted from one another, which share a name.
 * @param {RmmzMapEvent} event The event.
 * @param {number} digits How many digits its map writes a tile with.
 * @returns {string} The label; just "023 (05,22)" for an event whose name was cleared.
 */
const eventLabel = (event: RmmzMapEvent, digits: number): string =>
{
  const tile = `${padded(event.x, digits)},${padded(event.y, digits)}`;
  const place = `${padded(event.id, ID_DIGITS)} (${tile})`;

  // an event's name can be cleared, which leaves its id and tile to name it, with no dash trailing after nothing.
  return event.name === ''
    ? place
    : `${place} - ${event.name}`;
};

/**
 * Names one event of a map the way the pickers and rows do, for anything else that names it, such as the title of the
 * window editing it.
 * @param {EventsOfMap} map The map the event is on.
 * @param {RmmzMapEvent} event The event.
 * @returns {string} Such as "023 (05,22) - grudj boss".
 */
const labelOfEvent = (map: EventsOfMap, event: RmmzMapEvent): string =>
{
  return eventLabel(event, tileDigits(map));
};

/**
 * Words the events selected on a map for the status line: one event by its label, so a click says which event it
 * picked, and several by how many. One the map no longer holds, or one on a map not yet open, is counted instead.
 * @param {EventsOfMap | null} map The map, or null while it is still opening.
 * @param {readonly number[]} eventIds The ids selected on it.
 * @returns {string} Such as "023 (05,22) - grudj boss" or "3 events selected"; empty with none selected.
 */
const selectionStatus = (map: EventsOfMap | null, eventIds: readonly number[]): string =>
{
  if (eventIds.length === 0)
  {
    return '';
  }

  if (eventIds.length > 1)
  {
    return `${eventIds.length} events selected`;
  }

  // the selection is kept apart from the map, so the one event is looked for rather than assumed to be there.
  const [ eventId ] = eventIds;
  const event = map === null ? null : map.events[eventId] ?? null;
  return map === null || event === null
    ? '1 event selected'
    : labelOfEvent(map, event);
};

/**
 * Names an id the map no longer holds, so a command naming an event since deleted says so, rather than reading as some
 * other event or as nothing at all.
 * @param {number} id The id.
 * @returns {string} Such as "045 (not on this map)".
 */
const missingEventLabel = (id: number): string =>
{
  return `${padded(id, ID_DIGITS)} (not on this map)`;
};

/**
 * Lists the events of a map that a command can name, in id order, each labeled with its id, its tile and its name, so a
 * character picker offers them by name rather than asking for an id the author would have to go and look up.
 * @param {EventsOfMap} map The map.
 * @returns {readonly CharacterChoice[]} The events.
 */
const mapEventChoices = (map: EventsOfMap): readonly CharacterChoice[] =>
{
  const digits = tileDigits(map);

  // the list is indexed by id, so once the empty slots are gone the rest are already in id order.
  return map.events
    .filter((event): event is RmmzMapEvent => event !== null)
    .map(event => ({ id: event.id, label: eventLabel(event, digits) }));
};

/**
 * Finds the choice a command's character id names: the player below zero, the event running the command at zero, and
 * above zero an event of the map, or a choice saying the map no longer holds that event.
 * @param {readonly CharacterChoice[]} events The map's events.
 * @param {number} characterId The id the command holds.
 * @returns {CharacterChoice} The choice.
 */
const chosenCharacter = (events: readonly CharacterChoice[], characterId: number): CharacterChoice =>
{
  // the player and the event running the command are choices of their own.
  if (characterId < 0)
  {
    return PLAYER_CHOICE;
  }

  if (characterId === 0)
  {
    return THIS_EVENT_CHOICE;
  }

  // any other id is an event, which says so when it is gone from the map, rather than reading as some other event.
  const event = events.find(candidate => candidate.id === characterId);
  return event === undefined
    ? { id: characterId, label: missingEventLabel(characterId) }
    : event;
};

/**
 * Builds a character picker's choices: the player where the field offers it, the event running the command, then every
 * event of the map by id, tile and name. An event the command names that the map no longer holds leads the events, so
 * the command still shows it, and keeps it until another is picked.
 * @param {readonly CharacterChoice[]} events The map's events.
 * @param {boolean} offersPlayer Whether the field offers the player; one that only ever moves events does not.
 * @param {number} characterId The id the command holds.
 * @returns {readonly CharacterChoice[]} The choices, in the order the picker lists them.
 */
const characterChoices = (events: readonly CharacterChoice[], offersPlayer: boolean, characterId: number): readonly CharacterChoice[] =>
{
  const fixed = offersPlayer ? [ PLAYER_CHOICE, THIS_EVENT_CHOICE ] : [ THIS_EVENT_CHOICE ];

  // an event the map no longer holds still shows, so the command's value is never quietly lost.
  const chosen = chosenCharacter(events, characterId);
  const kept = chosen.id > 0 && events.every(choice => choice.id !== chosen.id) ? [ chosen ] : [];
  return [ ...fixed, ...kept, ...events ];
};

/**
 * Widens a lookup that names database rows to name the events of the list's map too, so a row reads "Move route for
 * 023 (05,22) - grudj boss" where it would read "Event #23", and a command naming an event since deleted says so, as
 * the pickers do. A list on no map, as a common event's is, keeps the lookup as it was, and its rows name events by id.
 * @param {NameLookup} lookup The lookup naming database rows.
 * @param {readonly CharacterChoice[] | null} events The map's events, or null for a list on no map.
 * @returns {NameLookup} The lookup.
 */
const withMapEvents = (lookup: NameLookup, events: readonly CharacterChoice[] | null): NameLookup =>
{
  if (events === null)
  {
    return lookup;
  }

  // a row asks once for each character it names, so the labels are found by id rather than searched for.
  const labels = new Map(events.map(event => [ event.id, event.label ]));
  return (kind, id) =>
  {
    // every other kind is a database row, which the lookup already names.
    if (kind !== 'event')
    {
      return lookup(kind, id);
    }

    return labels.get(id) ?? missingEventLabel(id);
  };
};

export { characterChoices, chosenCharacter, labelOfEvent, mapEventChoices, missingEventLabel, selectionStatus, withMapEvents };
export type { CharacterChoice, EventsOfMap };
