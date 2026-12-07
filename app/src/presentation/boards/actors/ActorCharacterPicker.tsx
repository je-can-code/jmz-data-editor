import { useState } from 'react';
import { Autocomplete, Box, Button, TextField, Typography } from '@mui/material';
import {
  CharacterCell,
  CharacterSheetGrid,
  useCharacterSheetImage,
  useCharacterSheetNames,
} from '@mapEditor/views/eventPage/characterSheetParts.tsx';

/**
 * How big the picker shows the actor's walking sprite.
 */
const PREVIEW_SIZE = 72;

/**
 * What the walking sprite picker takes.
 */
type ActorCharacterPickerProps = {
  readonly characterName: string;
  readonly characterIndex: number;
  readonly onChange: (characterName: string, characterIndex: number) => void;
};

/**
 * Picks an actor's walking sprite: the one chosen now, a box naming a sheet in img/characters, and that sheet's
 * characters to click. A big sheet, named with a leading "$", holds one character, picked as its first. The sprite
 * always faces down at rest here, since an actor's sprite has no direction or pose of its own to set. Without a server
 * that lists folders, the sheet's name is typed instead.
 * @param {ActorCharacterPickerProps} props The sprite and what to do with a new one.
 * @returns {React.JSX.Element} The picker.
 */
const ActorCharacterPicker = (props: ActorCharacterPickerProps) =>
{
  const { characterName, characterIndex, onChange } = props;
  const [ browsingSheet, setBrowsingSheet ] = useState(characterName);
  const sheetNames = useCharacterSheetNames();
  const previewSheet = useCharacterSheetImage(characterName);
  const browsingSheetImage = useCharacterSheetImage(browsingSheet);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {characterName === ''
          ? (
            <Box sx={{
              width: PREVIEW_SIZE,
              height: PREVIEW_SIZE,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 1,
              borderColor: 'divider',
              borderRadius: 1,
            }}>
              <Typography variant={'caption'} color={'text.secondary'}>No sprite</Typography>
            </Box>
          )
          : (
            <CharacterCell sheet={previewSheet} characterName={characterName} characterIndex={characterIndex}
              direction={2} pattern={1} size={PREVIEW_SIZE}/>
          )}
        {characterName === ''
          ? null
          : <Button size={'small'} onClick={() => onChange('', 0)}>Remove sprite</Button>}
      </Box>
      {sheetNames === null
        ? (
          <TextField size={'small'} sx={{ width: 260 }} label={'Character sheet'} value={browsingSheet}
            onChange={event => setBrowsingSheet(event.target.value)}/>
        )
        : (
          <Autocomplete
            size={'small'}
            sx={{ width: 260 }}
            options={sheetNames as string[]}
            value={browsingSheet === '' ? null : browsingSheet}
            onChange={(_event, picked) => setBrowsingSheet(picked ?? '')}
            renderInput={params => <TextField {...params} label={'Character sheet'}/>}
          />
        )}
      {browsingSheet === ''
        ? null
        : (
          <CharacterSheetGrid characterName={browsingSheet} sheet={browsingSheetImage}
            selected={characterName === browsingSheet} selectedIndex={characterIndex}
            onPick={cellIndex => onChange(browsingSheet, cellIndex)}/>
        )}
    </Box>
  );
};

export { ActorCharacterPicker };
