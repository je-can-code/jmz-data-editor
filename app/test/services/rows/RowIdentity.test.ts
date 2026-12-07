import { describe, expect, it } from 'vitest';
import { type KeyedIdentity, keyedByKey, keyedByLetterKey, NUMBERED, RowIdentities } from '@services/rows/RowIdentity.ts';
import { RowKeys } from '@services/rows/RowKeys.ts';

/**
 * `RowIdentities` is how every list tool learns what a row is known by, and it owes the lists one promise above all:
 * when content lands on a row, by a paste or a clear, the row keeps the number or key the rest of the project points
 * at it by. A database row keeps its id, which is its place in its table; a config row keeps its key. Lose either and
 * every troop, drop, quest condition or note naming that row quietly points somewhere else.
 */
describe('RowIdentities', () =>
{
  type Quest = { key: string; name: string };

  /**
   * A keyed list's identity, as the quests board would supply it.
   */
  const QUESTS: KeyedIdentity<Quest> = {
    kind: 'keyed',
    keyOf: (quest) => quest.key,
    withKey: (quest, key) => ({ ...quest, key: String(key) }),
    mintKey: (seed, taken) => RowKeys.unique(String(seed), taken),
  };

  describe('keyOf', () =>
  {
    it('reads a numbered row\'s id', () =>
    {
      // Arrange
      const row = { id: 7, name: 'Potion' };

      // Act
      const key = RowIdentities.keyOf(NUMBERED, row);

      // Assert
      expect(key)
        .toBe(7);
    });

    it('reads a keyed row\'s key through the list\'s own reader', () =>
    {
      // Arrange
      const row: Quest = { key: 'bera', name: 'The Matriarch' };

      // Act
      const key = RowIdentities.keyOf(QUESTS, row);

      // Assert
      expect(key)
        .toBe('bera');
    });
  });

  describe('takenKeys', () =>
  {
    it('gathers the key of every row in the list', () =>
    {
      // Arrange
      const rows: Quest[] = [ { key: 'bera', name: 'A' }, { key: 'yelena', name: 'B' } ];

      // Act
      const taken = RowIdentities.takenKeys(QUESTS, rows);

      // Assert
      expect([ ...taken ])
        .toEqual([ 'bera', 'yelena' ]);
    });
  });

  describe('keep', () =>
  {
    it('gives a numbered row the incoming content under the target\'s own id', () =>
    {
      // Arrange- content copied from row 7 landing on row 2.
      const target = { id: 2, name: 'Tonic' };
      const incoming = { id: 7, name: 'Potion' };

      // Act
      const kept = RowIdentities.keep(NUMBERED, target, incoming);

      // Assert- the name came across, the id did not.
      expect(kept)
        .toEqual({ id: 2, name: 'Potion' });
    });

    it('gives a keyed row the incoming content under the target\'s own key', () =>
    {
      // Arrange- content copied from one quest landing on another.
      const target: Quest = { key: 'bera', name: 'The Matriarch' };
      const incoming: Quest = { key: 'yelena', name: 'The Huntress' };

      // Act
      const kept = RowIdentities.keep(QUESTS, target, incoming);

      // Assert
      expect(kept)
        .toEqual({ key: 'bera', name: 'The Huntress' });
    });

    it('leaves the incoming row it was given as it was', () =>
    {
      // Arrange
      const target: Quest = { key: 'bera', name: 'The Matriarch' };
      const incoming: Quest = { key: 'yelena', name: 'The Huntress' };

      // Act
      RowIdentities.keep(QUESTS, target, incoming);

      // Assert
      expect(incoming.key)
        .toBe('yelena');
    });
  });

  describe('withKey', () =>
  {
    it('puts a numbered row under the id given', () =>
    {
      // Arrange
      const row = { id: 0, name: '' };

      // Act
      const keyed = RowIdentities.withKey(NUMBERED, row, 4);

      // Assert
      expect(keyed)
        .toEqual({ id: 4, name: '' });
    });

    it('puts a keyed row under the key given, through the list\'s own writer', () =>
    {
      // Arrange
      const row: Quest = { key: '', name: 'Blank' };

      // Act
      const keyed = RowIdentities.withKey(QUESTS, row, 'newQuest');

      // Assert
      expect(keyed)
        .toEqual({ key: 'newQuest', name: 'Blank' });
    });
  });

  describe('cloneSeed', () =>
  {
    it('uses the shared "_copy" seed when the list has no rule of its own', () =>
    {
      // Arrange- the quests identity carries no cloneSeed.
      const key = 'bera';

      // Act
      const seed = RowIdentities.cloneSeed(QUESTS, key);

      // Assert
      expect(seed)
        .toBe('bera_copy');
    });

    it('uses the list\'s own rule when it has one', () =>
    {
      // Arrange- a letters-only list, like the food groups.
      const lettersOnly: KeyedIdentity<Quest> = { ...QUESTS, cloneSeed: (key) => `${key}copy` };

      // Act
      const seed = RowIdentities.cloneSeed(lettersOnly, 'meat');

      // Assert
      expect(seed)
        .toBe('meatcopy');
    });
  });
});

/**
 * A key typed by hand is checked against every other row's key, never its own, or a row would always repeat itself.
 * `otherKeys` owes the key field exactly that set.
 */
describe('RowIdentities.otherKeys', () =>
{
  it('gathers every key but the row\'s own', () =>
  {
    // Arrange
    const identity = keyedByKey<{ key: string }>();
    const rows = [ { key: 'bera' }, { key: 'slime' }, { key: 'wolf' } ];

    // Act
    const others = RowIdentities.otherKeys(identity, rows, 1);

    // Assert
    expect([ ...others ])
      .toEqual([ 'bera', 'wolf' ]);
  });
});

/**
 * Most config lists keep their key in a string field named `key`, and `keyedByKey` is their identity, so it owes them
 * the shared rules exactly: it reads and rewrites that field alone, leaves the row it was handed as it was, and mints
 * new keys by {@link RowKeys.unique}.
 */
describe('keyedByKey', () =>
{
  /**
   * A row shaped like a quest, beside fields that must survive a key change.
   */
  type Keyed = { key: string; name: string; tags: string[] };

  it('reads a row\'s key', () =>
  {
    // Arrange
    const identity = keyedByKey<Keyed>();

    // Act
    const key = identity.keyOf({ key: 'bera', name: 'Bera', tags: [ 'hunt' ] });

    // Assert
    expect(key)
      .toBe('bera');
  });

  it('hands back a copy under another key, everything else kept and the original untouched', () =>
  {
    // Arrange
    const identity = keyedByKey<Keyed>();
    const row = { key: 'bera', name: 'Bera', tags: [ 'hunt' ] };

    // Act
    const rekeyed = identity.withKey(row, 'bera2');

    // Assert
    expect(rekeyed)
      .toEqual({ key: 'bera2', name: 'Bera', tags: [ 'hunt' ] });
    expect(row.key)
      .toBe('bera');
  });

  it('mints a key past the ones taken, by the shared rule', () =>
  {
    // Arrange- the seed and its 2 taken, with a gap at 4.
    const identity = keyedByKey<Keyed>();
    const taken = new Set([ 'newQuest', 'newQuest2', 'newQuest3', 'newQuest5' ]);

    // Act
    const key = identity.mintKey('newQuest', taken);

    // Assert
    expect(key)
      .toBe('newQuest4');
  });
});

/**
 * The food groups' keys hold letters alone, because the game's tag reads nothing else, so `keyedByLetterKey` owes
 * them keys with no digit and no underscore: a letter suffix on a repeat, and "copy" with no underscore on a clone.
 */
describe('keyedByLetterKey', () =>
{
  it('mints a repeat with a letter suffix', () =>
  {
    // Arrange
    const identity = keyedByLetterKey<{ key: string }>();
    const taken = new Set([ 'newgroup', 'newgroupb' ]);

    // Act
    const key = identity.mintKey('newgroup', taken);

    // Assert
    expect(key)
      .toBe('newgroupc');
  });

  it('seeds a clone with "copy" and no underscore', () =>
  {
    // Arrange
    const identity = keyedByLetterKey<{ key: string }>();

    // Act
    const seed = RowIdentities.cloneSeed(identity, 'meat');

    // Assert
    expect(seed)
      .toBe('meatcopy');
  });
});
