import { describe, expect, it } from 'vitest';
import {
  characterChoices,
  chosenCharacter,
  labelOfEvent,
  mapEventChoices,
  selectionStatus,
  withMapEvents,
  type CharacterChoice,
  type EventsOfMap,
} from '../../../../src/mapEditor/core/commandList/mapEventChoices.ts';
import type { NameLookup } from '../../../../src/mapEditor/core/commands/sentence.ts';
import { createMapEvent } from '../../../../src/mapEditor/core/model/eventModel.ts';

/*
 * A command that acts on a character names it by a number: below zero the player, zero the event running the command,
 * and above zero an event of the map by its id. An author knows a map's events by name and by where they stand, never
 * by id, so the character pickers owe them every event of the map in id order, each labeled with its id, the tile it
 * stands on and its name, padded so a list of them lines up: "023 (05,22) - grudj boss". The tile is what tells apart
 * events pasted from one another, which share a name. Ids take three digits, and tiles two, or three on a map more than
 * a hundred tiles across or down. The player and this event lead the list; a field that only ever moves events leaves
 * the player out. An id the map no longer holds stays shown, saying so, rather than reading as nothing or as some other
 * event, so opening a picker never loses what the command says. The rows of a list on a map name its events the same
 * way, while a list on no map, as a common event's is, names them as it always has.
 *
 * The window editing an event and the map's status line name it the same way too, so a click on the map says which
 * event it picked rather than only that it picked one. Several events selected are counted, and so is one the map no
 * longer holds, or one on a map still opening.
 */

/**
 * A map's events as the pickers offer them: a bath door and a lantern, with the ids between them empty.
 */
const EVENTS: readonly CharacterChoice[] = [
  { id: 1, label: '001 (03,04) - Bath door' },
  { id: 3, label: '003 (05,04) - Lantern' },
];

describe('mapEventChoices', () =>
{
  it('labels every event in id order by its id, tile and name, skipping the slots deleted events left empty', () =>
  {
    // Arrange: events 1 and 3 on a map ten tiles across, slot 2 left empty by a deletion; a tile on so small a map would
    // need only one digit.
    const events = [ null, { ...createMapEvent(1, 3, 4), name: 'Bath door' }, null, { ...createMapEvent(3, 5, 4), name: 'Lantern' } ];

    // Act.
    const choices = mapEventChoices({ events, width: 10, height: 8 });

    // Assert: nothing of an event's pages or note comes along.
    expect(choices)
      .toStrictEqual([ { id: 1, label: '001 (03,04) - Bath door' }, { id: 3, label: '003 (05,04) - Lantern' } ]);
  });

  it('names an event whose name was cleared by its id and tile alone', () =>
  {
    // Arrange: a named bath door beside an event whose name the author cleared.
    const events = [ null, { ...createMapEvent(1, 3, 4), name: 'Bath door' }, { ...createMapEvent(2, 4, 4), name: '' } ];

    // Act.
    const choices = mapEventChoices({ events, width: 10, height: 8 });

    // Assert.
    expect(choices.map(choice => choice.label))
      .toStrictEqual([ '001 (03,04) - Bath door', '002 (04,04)' ]);
  });

  it('writes tiles with three digits only on a map more than a hundred tiles across or down', () =>
  {
    // Arrange: one gate at the same tile on a map exactly a hundred across, one a tile wider, and one a tile taller.
    const events = [ null, { ...createMapEvent(1, 5, 7), name: 'Gate' } ];

    // Act.
    const labels = [
      mapEventChoices({ events, width: 100, height: 20 }),
      mapEventChoices({ events, width: 101, height: 20 }),
      mapEventChoices({ events, width: 20, height: 101 }),
    ].map(([ choice ]) => choice.label);

    // Assert.
    expect(labels)
      .toStrictEqual([ '001 (05,07) - Gate', '001 (005,007) - Gate', '001 (005,007) - Gate' ]);
  });
});

describe('chosenCharacter', () =>
{
  it('reads an id below zero as the player', () =>
  {
    // Arrange: nothing beyond the map's events.

    // Act.
    const chosen = chosenCharacter(EVENTS, -1);

    // Assert.
    expect(chosen)
      .toStrictEqual({ id: -1, label: 'Player' });
  });

  it('reads zero as the event running the command', () =>
  {
    // Arrange: nothing beyond the map's events.

    // Act.
    const chosen = chosenCharacter(EVENTS, 0);

    // Assert.
    expect(chosen)
      .toStrictEqual({ id: 0, label: 'This Event' });
  });

  it('reads an id the map holds as that event', () =>
  {
    // Arrange: nothing beyond the map's events, whose bath door must not be taken for the lantern.

    // Act.
    const chosen = chosenCharacter(EVENTS, 3);

    // Assert.
    expect(chosen)
      .toStrictEqual({ id: 3, label: '003 (05,04) - Lantern' });
  });

  it('says so when the map no longer holds the event an id names', () =>
  {
    // Arrange: nothing beyond the map's events, none of them event 2.

    // Act.
    const chosen = chosenCharacter(EVENTS, 2);

    // Assert.
    expect(chosen)
      .toStrictEqual({ id: 2, label: '002 (not on this map)' });
  });
});

describe('characterChoices', () =>
{
  it('offers the player, this event, then every event of the map', () =>
  {
    // Arrange: nothing beyond the map's events, the player named.

    // Act.
    const choices = characterChoices(EVENTS, true, -1);

    // Assert.
    expect(choices)
      .toStrictEqual([
        { id: -1, label: 'Player' },
        { id: 0, label: 'This Event' },
        { id: 1, label: '001 (03,04) - Bath door' },
        { id: 3, label: '003 (05,04) - Lantern' },
      ]);
  });

  it('leaves the player out of a field that does not offer it', () =>
  {
    // Arrange: nothing beyond the map's events, this event named.

    // Act.
    const choices = characterChoices(EVENTS, false, 0);

    // Assert.
    expect(choices.map(choice => choice.label))
      .toStrictEqual([ 'This Event', '001 (03,04) - Bath door', '003 (05,04) - Lantern' ]);
  });

  it('keeps an event the map no longer holds, leading the events, so the command still shows it', () =>
  {
    // Arrange: nothing beyond the map's events, event 2 named.

    // Act.
    const choices = characterChoices(EVENTS, true, 2);

    // Assert.
    expect(choices.map(choice => choice.label))
      .toStrictEqual([ 'Player', 'This Event', '002 (not on this map)', '001 (03,04) - Bath door', '003 (05,04) - Lantern' ]);
  });

  it('lists an event the map holds once, in its own place among the others', () =>
  {
    // Arrange: nothing beyond the map's events, the lantern named.

    // Act.
    const choices = characterChoices(EVENTS, true, 3);

    // Assert.
    expect(choices.map(choice => choice.label))
      .toStrictEqual([ 'Player', 'This Event', '001 (03,04) - Bath door', '003 (05,04) - Lantern' ]);
  });
});

describe('withMapEvents', () =>
{
  /**
   * Names database rows as the project would: item 3 is a herb, and nothing names an event.
   * @param {string} kind The kind of row.
   * @param {number} id The row id.
   * @returns {string | null} The herb's name for item 3, null for the rest.
   */
  const database: NameLookup = (kind, id) => (kind === 'item' && id === 3 ? 'Herb' : null);

  it('names an event of the map by its label', () =>
  {
    // Arrange: the map's events, whose bath door must not be taken for the lantern.
    const lookup = withMapEvents(database, EVENTS);

    // Act.
    const name = lookup('event', 3);

    // Assert.
    expect(name)
      .toBe('003 (05,04) - Lantern');
  });

  it('says an event the map no longer holds is not on it', () =>
  {
    // Arrange: the map's events, none of them event 2.
    const lookup = withMapEvents(database, EVENTS);

    // Act.
    const name = lookup('event', 2);

    // Assert.
    expect(name)
      .toBe('002 (not on this map)');
  });

  it('leaves every other kind of row to the database, even one whose id an event shares', () =>
  {
    // Arrange: the map's events, the lantern among them as event 3.
    const lookup = withMapEvents(database, EVENTS);

    // Act.
    const name = lookup('item', 3);

    // Assert.
    expect(name)
      .toBe('Herb');
  });

  it('keeps the lookup as it was for a list on no map', () =>
  {
    // Arrange: nothing beyond the database's lookup.

    // Act.
    const lookup = withMapEvents(database, null);

    // Assert.
    expect(lookup)
      .toBe(database);
  });
});

/**
 * A map 120 tiles across, so its tiles take three digits, holding a driller at 5, 22 with event 2's slot left empty.
 * @returns {EventsOfMap} The map.
 */
const wideMap = (): EventsOfMap => ({
  events: [ null, { ...createMapEvent(1, 3, 4), name: 'Bath door' }, null, { ...createMapEvent(3, 5, 22), name: 'driller' } ],
  width: 120,
  height: 40,
});

describe('labelOfEvent', () =>
{
  it('names an event as the pickers do, its tiles as wide as its map writes them', () =>
  {
    // Arrange.
    const map = wideMap();

    // Act.
    const label = labelOfEvent(map, map.events[3] as NonNullable<EventsOfMap['events'][number]>);

    // Assert.
    expect(label)
      .toBe('003 (005,022) - driller');
  });
});

describe('selectionStatus', () =>
{
  it('says nothing with nothing selected', () =>
  {
    // Arrange: nothing beyond the map.
    const map = wideMap();

    // Act.
    const statuses = [ selectionStatus(map, []), selectionStatus(map, [ 3 ]) ];

    // Assert: one selected beside it says something, so the empty words are the empty selection's.
    expect(statuses)
      .toStrictEqual([ '', '003 (005,022) - driller' ]);
  });

  it('counts several events selected', () =>
  {
    // Arrange.
    const map = wideMap();

    // Act.
    const status = selectionStatus(map, [ 1, 3 ]);

    // Assert.
    expect(status)
      .toBe('2 events selected');
  });

  it('names the one event selected by its id, tile and name, never another on the map', () =>
  {
    // Arrange: the bath door is on the map too.
    const map = wideMap();

    // Act.
    const status = selectionStatus(map, [ 1 ]);

    // Assert.
    expect(status)
      .toBe('001 (003,004) - Bath door');
  });

  it('counts one event the map no longer holds', () =>
  {
    // Arrange: event 2's slot is empty.
    const map = wideMap();

    // Act.
    const statuses = [ selectionStatus(map, [ 2 ]), selectionStatus(map, [ 7 ]) ];

    // Assert: an emptied slot and an id past the end both count.
    expect(statuses)
      .toStrictEqual([ '1 event selected', '1 event selected' ]);
  });

  it('counts one event on a map still opening', () =>
  {
    // Arrange: nothing beyond the selection; the map is not open yet.

    // Act.
    const status = selectionStatus(null, [ 3 ]);

    // Assert.
    expect(status)
      .toBe('1 event selected');
  });
});
