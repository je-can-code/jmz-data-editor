import { useState } from 'react';
import { Box, Button, Collapse, TextField, Typography } from '@mui/material';
import { galleryLabel } from '@mapEditor/core/eventPage/characterGallery.ts';
import { CharacterGallery } from '@mapEditor/views/eventPage/CharacterGallery.tsx';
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
 * Picks an actor's walking sprite, the way the face beside it is picked: the sprite chosen now, named beside it, as
 * a button that unfolds a gallery of every sheet in img/characters, where one click on a character picks it and
 * folds the gallery away. A big sheet, named with a leading "$", holds one character, picked as its first. The
 * sprite always faces down at rest here, since an actor's sprite has no direction or pose of its own to set. Without
 * a server that lists folders, the sheet's name is typed instead, and its characters are picked from that one
 * sheet's grid.
 * @param {ActorCharacterPickerProps} props The sprite and what to do with a new one.
 * @returns {React.JSX.Element} The picker.
 */
const ActorCharacterPicker = (props: ActorCharacterPickerProps) =>
{
  const { characterName, characterIndex, onChange } = props;
  const [ open, setOpen ] = useState(false);
  const [ browsingSheet, setBrowsingSheet ] = useState(characterName);
  const sheetNames = useCharacterSheetNames();
  const previewSheet = useCharacterSheetImage(characterName);
  const browsingSheetImage = useCharacterSheetImage(browsingSheet);
  const label = galleryLabel({ characterName, characterIndex });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box
          component={'button'}
          type={'button'}
          aria-label={characterName === '' ? 'Choose a sprite' : `Sprite: ${label}`}
          onClick={() => setOpen(!open)}
          sx={{ p: 0, border: 1, borderColor: open ? 'primary.main' : 'divider', borderRadius: 1, cursor: 'pointer', bgcolor: 'transparent' }}
        >
          {characterName === ''
            ? (
              <Box sx={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography variant={'caption'} color={'text.secondary'}>No sprite</Typography>
              </Box>
            )
            : (
              <CharacterCell sheet={previewSheet} characterName={characterName} characterIndex={characterIndex}
                direction={2} pattern={1} size={PREVIEW_SIZE}/>
            )}
        </Box>
        {characterName === ''
          ? null
          : (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
              {/* name the sheet too, so the file behind the picture can still be found in the folder. */}
              <Typography variant={'body2'} color={'text.secondary'} noWrap title={label} sx={{ maxWidth: '100%' }}>
                {label}
              </Typography>
              <Button size={'small'} onClick={() => onChange('', 0)}>Remove sprite</Button>
            </Box>
          )}
      </Box>
      <Collapse in={open} unmountOnExit>
        {sheetNames === null
          ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <TextField size={'small'} sx={{ width: 260 }} label={'Character sheet'} value={browsingSheet}
                onChange={event => setBrowsingSheet(event.target.value)}/>
              {browsingSheet === ''
                ? null
                : (
                  <CharacterSheetGrid characterName={browsingSheet} sheet={browsingSheetImage}
                    selected={characterName === browsingSheet} selectedIndex={characterIndex}
                    onPick={cellIndex => onChange(browsingSheet, cellIndex)}/>
                )}
            </Box>
          )
          : (
            <CharacterGallery
              sheets={sheetNames}
              characterName={characterName}
              characterIndex={characterIndex}
              onPick={(name, index) =>
              {
                // one click settles both the sheet and the character, so the gallery's work is done.
                onChange(name, index);
                setOpen(false);
              }}
              onClose={() => setOpen(false)}
            />
          )}
      </Collapse>
    </Box>
  );
};

export { ActorCharacterPicker };
