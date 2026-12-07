import RPG_Trait = Rmmz.Data.RPG_Trait;

/**
 * The trait code that sets a battler's slot type, and the slot type that means Dual Wield.
 */
const SLOT_TYPE_TRAIT_CODE = 55;
const DUAL_WIELD_SLOT_TYPE = 1;

/**
 * The equip type every weapon carries, which is also the first slot's.
 */
const WEAPON_EQUIP_TYPE = 1;

/**
 * One starting equipment slot as the Gear tab draws it: where it sits in {@code equips}, what System calls it, and
 * which kind of item it holds.
 */
type EquipSlot = {
  readonly index: number;
  readonly label: string;
  readonly holdsWeapons: boolean;
  readonly equipTypeId: number;
};

/**
 * The engine's rules for an actor's starting equipment, so the Gear tab offers exactly what each slot can hold and
 * writes {@code equips} the way RPG Maker reads it. The engine puts {@code equips[j]} into slot {@code j}; the slots
 * are System's equip types from the second on, and the second slot holds weapons instead under Dual Wield.
 */
class StartingEquipment
{
  /**
   * Determines whether any of the given traits grants Dual Wield.
   * @param {readonly RPG_Trait[]} traits The traits to look through, such as the actor's and its class's together.
   * @returns {boolean} True when one of them sets the slot type to Dual Wield.
   */
  static isDualWield(traits: readonly RPG_Trait[]): boolean
  {
    return traits.some(trait => trait.code === SLOT_TYPE_TRAIT_CODE && trait.dataId === DUAL_WIELD_SLOT_TYPE);
  }

  /**
   * Lays out the starting equipment slots from System's equip types, the way the engine lays out an actor's slots.
   * @param {readonly string[]} equipTypes System's equip type names, with RPG Maker's empty first entry.
   * @param {boolean} dualWield Whether the actor dual wields, which turns the second slot into a weapon slot.
   * @returns {EquipSlot[]} One slot per equip type after the first entry, in order.
   */
  static slots(equipTypes: readonly string[], dualWield: boolean): EquipSlot[]
  {
    // the first entry is RPG Maker's empty placeholder, so slot j holds equip type j + 1.
    return equipTypes.slice(1).map((label, index) =>
    {
      // the second slot holds a second weapon under Dual Wield, and keeps its own name.
      const equipTypeId = dualWield && index === 1
        ? WEAPON_EQUIP_TYPE
        : index + 1;

      return { index, label, holdsWeapons: equipTypeId === WEAPON_EQUIP_TYPE, equipTypeId };
    });
  }

  /**
   * Reads the item a slot starts with.
   * @param {readonly number[]} equips The stored starting equipment.
   * @param {number} slotIndex The slot.
   * @returns {number} The item's id, or 0 for nothing, including a slot past the end of what is stored.
   */
  static itemAt(equips: readonly number[], slotIndex: number): number
  {
    return equips[ slotIndex ] ?? 0;
  }

  /**
   * Puts an item into one slot. The list grows to reach the slot, filled with nothing, and never shrinks, so entries
   * past System's slots, such as a slot a plugin adds in game, are kept exactly as they are.
   * @param {readonly number[]} equips The stored starting equipment.
   * @param {number} slotIndex The slot to fill.
   * @param {number} itemId The item's id, or 0 for nothing.
   * @returns {number[]} The new starting equipment.
   */
  static withItem(equips: readonly number[], slotIndex: number, itemId: number): number[]
  {
    // grow to reach the slot, never shrinking, so nothing stored past it is lost.
    const length = Math.max(equips.length, slotIndex + 1);
    const grown = Array.from({ length }, (_unused, index) => StartingEquipment.itemAt(equips, index));
    grown[ slotIndex ] = itemId;
    return grown;
  }
}

export { StartingEquipment };
export type { EquipSlot };
