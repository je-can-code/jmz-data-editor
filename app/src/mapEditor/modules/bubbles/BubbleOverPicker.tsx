import React from 'react';
import { Autocomplete, TextField } from '@mui/material';
import type { MessageSettingProps } from '../../core/modules/PluginModule.ts';
import { bubblePicks, messageBubbleTarget, withBubbleTarget } from './bubbleTargets.ts';

/**
 * Picks who a message floats over from one list, so the author never types the code for it: no bubble, the player, the
 * event running the message, every actor by name, then every event of the map as "023 (05,22) - grudj boss". Typing
 * narrows the list, so an event is found by any part of its name, its id or its tile. The pick is written into the text
 * as the code the game reads, which the text box then shows, and a target written by hand that the list does not hold
 * still shows by name, untouched until another is picked.
 * @param {MessageSettingProps} props The message's text, what takes a new one, and the map's events and the actors.
 * @returns {React.JSX.Element} The picker.
 */
const BubbleOverPicker = (props: MessageSettingProps) =>
{
  const { text, onText, sources } = props;
  const { choices, chosen } = bubblePicks(sources, messageBubbleTarget(text));
  return (
    <Autocomplete
      size={'small'}
      fullWidth
      disableClearable
      options={choices}
      value={chosen}
      isOptionEqualToValue={(option, current) => option.target === current.target}
      getOptionLabel={choice => choice.label}
      getOptionKey={choice => choice.target}
      onChange={(_event, picked) => onText(withBubbleTarget(text, picked.target))}
      renderInput={params => <TextField {...params} label={'Bubble over'}/>}
    />
  );
};

export { BubbleOverPicker };
