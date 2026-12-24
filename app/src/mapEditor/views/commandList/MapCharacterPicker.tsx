import React from 'react';
import { Autocomplete, TextField } from '@mui/material';
import { characterChoices, chosenCharacter, type CharacterChoice } from '../../core/commandList/mapEventChoices.ts';

/**
 * What the map character picker takes.
 */
type MapCharacterPickerProps = {
  readonly label: string;

  /**
   * The character the command names: below zero the player, zero the event running it, above zero an event by id.
   */
  readonly value: number;
  readonly onChange: (characterId: number) => void;

  /**
   * Whether the player is offered; a field that only ever moves events, as Set Event Location's does, leaves it out.
   */
  readonly offersPlayer: boolean;

  /**
   * The events of the map the command's list belongs to, each labeled with its id, tile and name.
   */
  readonly events: readonly CharacterChoice[];

  /**
   * How wide the picker stands: a number of pixels, or a share of its cell.
   */
  readonly width: number | string;
};

/**
 * Picks the character a command acts on from one list, the way the author knows the map rather than by id: the player,
 * the event running the command, then every event of the map as "023 (05,22) - grudj boss", its id, the tile it stands
 * on and its name. Typing narrows the list, so an event is found by any part of its name, its id or its tile.
 * @param {MapCharacterPickerProps} props The character, the map's events, and what to do with a new character.
 * @returns {React.JSX.Element} The picker.
 */
const MapCharacterPicker = (props: MapCharacterPickerProps) =>
{
  const { label, value, onChange, offersPlayer, events, width } = props;
  return (
    <Autocomplete
      size={'small'}
      sx={{ width }}
      disableClearable
      options={characterChoices(events, offersPlayer, value)}
      value={chosenCharacter(events, value)}
      isOptionEqualToValue={(option, current) => option.id === current.id}
      getOptionLabel={choice => choice.label}
      onChange={(_event, picked) => onChange(picked.id)}
      renderInput={params => <TextField {...params} label={label}/>}
    />
  );
};

export { MapCharacterPicker };
export type { MapCharacterPickerProps };
