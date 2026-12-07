import { describe, expect, it } from 'vitest';
import { RPG_ActorDomainModel } from '@core/domain/entities/RPG_ActorDomainModel.ts';
import RPG_Actor = Rmmz.Implementations.RPG_Actor;

/**
 * The Actors board edits every field RPG Maker stores on an actor, and keeps every tag in the note alone. The model
 * owes its callers three things. An actor nobody edits comes back out exactly as it went in, note and all, so a save
 * after merely visiting it changes nothing about it; that includes an `equips` list shorter than the project's
 * slots, which RPG Maker leaves short. Every field the board edits is written back on save. And the lists it hands
 * out are its own copies, so an edit to one actor's gear or traits can never leak into another's.
 */
describe('RPG_ActorDomainModel', () =>
{
  /**
   * Jerald, copied from Chef Adventure's Actors.json: a note full of tags, and five starting items.
   */
  const JERALD: RPG_Actor = {
    id: 1,
    name: 'Jerald',
    note: '<defaultAi:vanguard>\n<baseSlots:[5 + Math.floor(a.level/10)]>\n<hrgBuffPlus:[1 + (a.level*0.5)]>\n'
      + '<mrgBuffPlus:[0.5 + (a.level*0.15)]>\n<trgBuffPlus:[0.1 + (a.level*0.1)]>\n<passive:[250]>\n<sight:5>\n'
      + '<pursuit:15>',
    battlerName: 'chara_je',
    traits: [
      { code: 11, dataId: 4, value: 3 },
      { code: 11, dataId: 6, value: 0.5 },
      { code: 11, dataId: 7, value: 0.5 },
      { code: 13, dataId: 9, value: 2 },
      { code: 13, dataId: 17, value: 0.25 },
    ],
    characterIndex: 0,
    characterName: '$chara_je',
    classId: 1,
    equips: [ 101, 11, 41, 71, 0 ],
    faceIndex: 1,
    faceName: 'face_je',
    initialLevel: 1,
    maxLevel: 99,
    nickname: '"The Potato Expert"',
    profile: 'Some kind of entity with a penchant for big mouthfuls of potatoes.\nHas a tendency to lose his patience '
      + 'with what he deems unintelligence.',
  } as RPG_Actor;

  /**
   * Rupert, copied from Chef Adventure's Actors.json: four starting items, one short of the project's five slots,
   * and a text code in his profile.
   */
  const RUPERT: RPG_Actor = {
    id: 2,
    name: 'Rupert',
    note: '<defaultAi:wizard>\n<baseSlots:[5 + Math.floor(a.level/10)]>\n<hrgBuffPlus:[0.5 + (a.level*0.25)]>\n'
      + '<mrgBuffPlus:[1 + (a.level*0.25)]>\n<trgBuffPlus:[0.1 + (a.level*0.05)]>\n<passive:[250]>\n<sight:5>\n'
      + '<pursuit:15>',
    battlerName: 'chara_rp',
    traits: [
      { code: 11, dataId: 2, value: 1.5 },
      { code: 11, dataId: 4, value: 0.5 },
      { code: 13, dataId: 15, value: 1.5 },
      { code: 14, dataId: 9, value: 1 },
    ],
    characterIndex: 0,
    characterName: '$chara_rp',
    classId: 13,
    equips: [ 141, 1, 31, 61 ],
    faceIndex: 1,
    faceName: 'face_rp',
    initialLevel: 1,
    maxLevel: 99,
    nickname: '"The Cheese Tongue"',
    profile: 'A fellow from Earth who is not only a mage, but a cheese connoisseur as well.\nHe has a bit more '
      + 'experience in the adventuring department than \\N[1], but isn\'t very assertive.',
  } as RPG_Actor;

  /**
   * Yelena, copied from Chef Adventure's Actors.json: an empty note, and a starting level past 99.
   */
  const YELENA: RPG_Actor = {
    id: 3,
    name: 'Yelena',
    note: '',
    battlerName: '',
    traits: [],
    characterIndex: 0,
    characterName: '$People4-7',
    classId: 1,
    equips: [ 0, 0, 0, 0, 0 ],
    faceIndex: 7,
    faceName: 'People4',
    initialLevel: 100,
    maxLevel: 99,
    nickname: '',
    profile: '',
  } as RPG_Actor;

  describe('toRmmz', () =>
  {
    it('hands back Jerald exactly as he loaded, his note\'s tags untouched', () =>
    {
      // Arrange
      const actor = new RPG_ActorDomainModel(structuredClone(JERALD));

      // Act
      const row = actor.toRmmz();

      // Assert
      expect(row)
        .toEqual(JERALD);
    });

    it('hands back Rupert exactly as he loaded, keeping his four starting items four', () =>
    {
      // Arrange
      const actor = new RPG_ActorDomainModel(structuredClone(RUPERT));

      // Act
      const row = actor.toRmmz();

      // Assert
      expect(row)
        .toEqual(RUPERT);
      expect(row.equips)
        .toHaveLength(4);
    });

    it('hands back Yelena exactly as she loaded, empty note and level 100 start included', () =>
    {
      // Arrange
      const actor = new RPG_ActorDomainModel(structuredClone(YELENA));

      // Act
      const row = actor.toRmmz();

      // Assert
      expect(row)
        .toEqual(YELENA);
    });

    it('writes back every field the board edits', () =>
    {
      // Arrange- every edited field moved off what Yelena loaded with.
      const actor = new RPG_ActorDomainModel(structuredClone(YELENA));
      actor.name = 'Yelena the Bold';
      actor.note = '<defaultAi:medic>';
      actor.nickname = '"The Ladle"';
      actor.profile = 'A cook of renown.';
      actor.classId = 13;
      actor.initialLevel = 120;
      actor.faceName = 'face_ye';
      actor.faceIndex = 2;
      actor.characterName = '$chara_ye';
      actor.characterIndex = 1;
      actor.battlerName = 'chara_ye';
      actor.equips = [ 101, 0, 0, 0, 0, 7 ];
      actor.traits = [ { code: 55, dataId: 1, value: 1 } ];

      // Act
      const row = actor.toRmmz();

      // Assert
      expect(row)
        .toEqual({
          id: 3,
          name: 'Yelena the Bold',
          note: '<defaultAi:medic>',
          battlerName: 'chara_ye',
          traits: [ { code: 55, dataId: 1, value: 1 } ],
          characterIndex: 1,
          characterName: '$chara_ye',
          classId: 13,
          equips: [ 101, 0, 0, 0, 0, 7 ],
          faceIndex: 2,
          faceName: 'face_ye',
          initialLevel: 120,
          maxLevel: 99,
          nickname: '"The Ladle"',
          profile: 'A cook of renown.',
        });
    });

    it('hands out its own copies of the gear and traits, so editing the row leaves the actor alone', () =>
    {
      // Arrange
      const actor = new RPG_ActorDomainModel(structuredClone(JERALD));
      const row = actor.toRmmz();

      // Act
      row.equips[ 0 ] = 999;
      row.traits[ 0 ].value = 999;

      // Assert
      expect(actor.equips[ 0 ])
        .toBe(101);
      expect(actor.traits[ 0 ].value)
        .toBe(3);
    });
  });
});
