import { describe, expect, it } from 'vitest';
import { StartingEquipment } from '@services/actors/StartingEquipment.ts';

/**
 * The Gear tab offers each starting equipment slot exactly what the engine lets it hold, and writes `equips` the way
 * the engine reads it. `StartingEquipment` owes the tab four things. Dual Wield is recognized from the one trait that
 * grants it, and no other. The slots follow System's equip types, with the second slot holding weapons under Dual
 * Wield. A slot past the end of what is stored reads as empty. And writing one slot never shrinks the list, so
 * entries past System's slots, which a plugin can use in game, survive any edit.
 */
describe('StartingEquipment.isDualWield', () =>
{
  it('recognizes the slot type trait that grants Dual Wield', () =>
  {
    // Arrange- beside a Seal Equip trait, which shares the data id but not the code.
    const traits = [ { code: 54, dataId: 1, value: 1 }, { code: 55, dataId: 1, value: 1 } ];

    // Act
    const dualWield = StartingEquipment.isDualWield(traits);

    // Assert
    expect(dualWield)
      .toBe(true);
  });

  it('does not count a slot type trait set to the normal slot type', () =>
  {
    // Arrange
    const traits = [ { code: 55, dataId: 0, value: 1 } ];

    // Act
    const dualWield = StartingEquipment.isDualWield(traits);

    // Assert
    expect(dualWield)
      .toBe(false);
  });
});

describe('StartingEquipment.slots', () =>
{
  /**
   * Chef Adventure's equip types, as System.json stores them.
   */
  const EQUIP_TYPES = [ '', 'Weapon', 'Offhand', 'Body', 'Feet', 'Accessory' ];

  it('lays out one slot per equip type, with only the first holding weapons', () =>
  {
    // Arrange- nothing beyond Chef Adventure's equip types.
    const equipTypes = EQUIP_TYPES;

    // Act
    const slots = StartingEquipment.slots(equipTypes, false);

    // Assert
    expect(slots)
      .toEqual([
        { index: 0, label: 'Weapon', holdsWeapons: true, equipTypeId: 1 },
        { index: 1, label: 'Offhand', holdsWeapons: false, equipTypeId: 2 },
        { index: 2, label: 'Body', holdsWeapons: false, equipTypeId: 3 },
        { index: 3, label: 'Feet', holdsWeapons: false, equipTypeId: 4 },
        { index: 4, label: 'Accessory', holdsWeapons: false, equipTypeId: 5 },
      ]);
  });

  it('turns the second slot into a weapon slot under Dual Wield, keeping its name', () =>
  {
    // Arrange
    const equipTypes = EQUIP_TYPES;

    // Act
    const slots = StartingEquipment.slots(equipTypes, true);

    // Assert
    expect(slots[ 1 ])
      .toEqual({ index: 1, label: 'Offhand', holdsWeapons: true, equipTypeId: 1 });
    expect(slots[ 2 ])
      .toEqual({ index: 2, label: 'Body', holdsWeapons: false, equipTypeId: 3 });
  });
});

describe('StartingEquipment.itemAt', () =>
{
  it('reads the item stored in a slot', () =>
  {
    // Arrange
    const equips = [ 3, 0, 7 ];

    // Act
    const itemId = StartingEquipment.itemAt(equips, 2);

    // Assert
    expect(itemId)
      .toBe(7);
  });

  it('reads a slot past the end of what is stored as empty', () =>
  {
    // Arrange
    const equips = [ 3, 0, 7 ];

    // Act
    const itemId = StartingEquipment.itemAt(equips, 4);

    // Assert
    expect(itemId)
      .toBe(0);
  });
});

describe('StartingEquipment.withItem', () =>
{
  it('grows the list to reach a slot past its end, filling the gap with nothing', () =>
  {
    // Arrange- Rupert's four entries, one short of Chef Adventure's five slots.
    const equips = [ 15, 0, 81, 0 ];

    // Act
    const written = StartingEquipment.withItem(equips, 4, 120);

    // Assert
    expect(written)
      .toEqual([ 15, 0, 81, 0, 120 ]);
  });

  it('changes only the slot written, keeping entries past it', () =>
  {
    // Arrange- six entries, the last for a slot a plugin adds in game.
    const equips = [ 15, 0, 81, 0, 120, 133 ];

    // Act
    const written = StartingEquipment.withItem(equips, 0, 16);

    // Assert
    expect(written)
      .toEqual([ 16, 0, 81, 0, 120, 133 ]);
    expect(equips)
      .toEqual([ 15, 0, 81, 0, 120, 133 ]);
  });
});
