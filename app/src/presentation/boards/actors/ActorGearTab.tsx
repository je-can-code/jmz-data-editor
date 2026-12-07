import { useMemo } from 'react';
import { Autocomplete, Box, Stack, TextField, Typography } from '@mui/material';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { IconSetSprite } from '@presentation/components/icons/IconSetSprite.tsx';
import { PassiveStatesFields } from '@presentation/components/passives/PassiveStatesFields.tsx';
import TraitEditor from '@presentation/components/traits/TraitEditor.tsx';
import { useArmors } from '@presentation/context/resources/armors.context.tsx';
import { useWeapons } from '@presentation/context/resources/weapons.context.tsx';
import { useProjectPath } from '@presentation/context/project-path.context.tsx';
import { type EquipSlot, StartingEquipment } from '@services/actors/StartingEquipment.ts';
import { PassiveGrantParser } from '@services/parsers/PassiveGrantParser.ts';
import { SystemService } from '@services/SystemService.ts';
import { type ActorTabProps } from '@boards/actors/actorTabProps.ts';
import RPG_Trait = Rmmz.Data.RPG_Trait;

/**
 * One item as a starting equipment slot offers it.
 */
type EquipOption = {
  readonly id: number;
  readonly label: string;
  readonly iconIndex: number;
};

/**
 * The choice of nothing at all, first in every slot.
 */
const NOTHING: EquipOption = { id: 0, label: 'None', iconIndex: 0 };

/**
 * Turns a weapon or armor into the option a slot offers.
 * @param {{ id: number, name: string, iconIndex: number }} item The weapon or armor.
 * @returns {EquipOption} The option.
 */
const equipOptionOf = (item: { id: number; name: string; iconIndex: number }): EquipOption =>
{
  return { id: item.id, label: `${item.id}: ${item.name}`, iconIndex: item.iconIndex };
};

/**
 * One starting equipment slot: the item it starts with, picked from every item that fits it, its icon beside it.
 * @param {{ slot: EquipSlot, options: readonly EquipOption[], itemId: number, onPick: (itemId: number) => void }} props
 * The slot, what fits it, the item it holds now and what to do with a new one.
 * @returns {React.JSX.Element} The slot's picker.
 */
const EquipSlotField = (props: {
  slot: EquipSlot;
  options: readonly EquipOption[];
  itemId: number;
  onPick: (itemId: number) => void;
}) =>
{
  const { slot, options, itemId, onPick } = props;

  // nothing at all is always on offer, first.
  const offered = [ NOTHING, ...options ];

  // an item that doesn't fit the slot still shows, since the game drops it when the actor joins.
  const value = offered.find(option => option.id === itemId)
    ?? { id: itemId, label: `${itemId}: (doesn't fit this slot)`, iconIndex: 0 };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={{ width: 28, display: 'flex', justifyContent: 'center' }}>
        {value.iconIndex > 0
          ? <IconSetSprite iconIndex={value.iconIndex} sizePx={24}/>
          : null}
      </Box>
      <Autocomplete<EquipOption, false, true, false>
        size={'small'}
        options={offered}
        value={value}
        disableClearable
        getOptionLabel={option => option.label}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_event, picked) => onPick(picked.id)}
        renderOption={(optionProps, option) =>
        {
          const { key, ...liProps } = optionProps;
          return (
            <li key={key} {...liProps}>
              <Stack direction={'row'} spacing={1} alignItems={'center'}>
                <Box sx={{ width: 20, display: 'flex', justifyContent: 'center' }}>
                  {option.iconIndex > 0
                    ? <IconSetSprite iconIndex={option.iconIndex} sizePx={20}/>
                    : null}
                </Box>
                <Typography variant={'body2'} component={'span'}>{option.label}</Typography>
              </Stack>
            </li>
          );
        }}
        renderInput={params => <TextField {...params} label={slot.label}/>}
        sx={{ flexGrow: 1, maxWidth: 420 }}
      />
    </Box>
  );
};

/**
 * What the actor starts wearing, its own traits, and the passive states it always carries. Each equipment slot
 * offers every item of its kind, with no check against what the class can wear: Chef Adventure hands out what an
 * actor can wear through its class's skills and their passive states, which a check against the class alone would
 * miss.
 * @param {ActorTabProps} props The actor, its class and how to change the actor.
 * @returns {React.JSX.Element} The tab.
 */
const ActorGearTab = (props: ActorTabProps) =>
{
  const { actor, actorClass, patch, writeNote } = props;
  const { data: weapons } = useWeapons();
  const { data: armors } = useArmors();
  const { systemDataGeneration } = useProjectPath();

  // every weapon fits a weapon slot.
  const weaponOptions = useMemo((): EquipOption[] => weapons.map(equipOptionOf), [ weapons ]);

  // armors fit the slot of their own equip type, so group them by it once.
  const armorOptionsByType = useMemo((): ReadonlyMap<number, EquipOption[]> =>
  {
    const byType = new Map<number, EquipOption[]>();
    armors.forEach(armor =>
    {
      const options = byType.get(armor.etypeId) ?? [];
      options.push(equipOptionOf(armor));
      byType.set(armor.etypeId, options);
    });
    return byType;
  }, [ armors ]);

  // Dual Wield on the actor or its class turns the second slot into a weapon slot.
  const classTraits: RPG_Trait[] = actorClass === null
    ? []
    : actorClass.traits;
  const dualWield = StartingEquipment.isDualWield([ ...actor.traits, ...classTraits ]);

  // System's slots arrive with the system data; until then there are none to draw.
  const equipTypes = systemDataGeneration === 0
    ? []
    : SystemService.equipTypes;
  const slots = StartingEquipment.slots(equipTypes, dualWield);

  /**
   * Lists the items that fit a slot.
   * @param {EquipSlot} slot The slot.
   * @returns {readonly EquipOption[]} Its items.
   */
  const optionsFor = (slot: EquipSlot): readonly EquipOption[] =>
  {
    return slot.holdsWeapons
      ? weaponOptions
      : armorOptionsByType.get(slot.equipTypeId) ?? [];
  };

  return (
    <Stack spacing={2}>
      <BoardSectionCard title={'Starting equipment'}>
        <Stack spacing={1.5}>
          {slots.map(slot => (
            <EquipSlotField
              key={slot.index}
              slot={slot}
              options={optionsFor(slot)}
              itemId={StartingEquipment.itemAt(actor.equips, slot.index)}
              onPick={(itemId) => patch({ equips: StartingEquipment.withItem(actor.equips, slot.index, itemId) })}
            />
          ))}
        </Stack>
      </BoardSectionCard>

      <BoardSectionCard title={'Traits'} collapsible>
        <TraitEditor
          selectedTraits={actor.traits}
          updateEnemyTraits={(traits: RPG_Trait[]) => patch({ traits })}
        />
      </BoardSectionCard>

      <BoardSectionCard title={'Passive states'}>
        <Stack spacing={1.5}>
          <Typography variant={'caption'} color={'text.secondary'}>
            States this actor always carries. A unique state applies once, however many sources grant it.
          </Typography>
          <PassiveStatesFields
            passiveStateIds={PassiveGrantParser.readPassiveStateIds(actor.note)}
            uniquePassiveStateIds={PassiveGrantParser.readUniquePassiveStateIds(actor.note)}
            onChange={(passive, unique) => writeNote(PassiveGrantParser.write(actor.note, passive, unique))}
          />
        </Stack>
      </BoardSectionCard>
    </Stack>
  );
};

export { ActorGearTab };
