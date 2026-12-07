import { ChangeEvent } from 'react';
import { Box, Grid, Stack, TextField, Typography } from '@mui/material';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { FacePicker } from '@mapEditor/views/commandEditors/FacePicker.tsx';
import { MessagePreview } from '@mapEditor/views/commandEditors/MessagePreview.tsx';
import { useEditorEnvironment } from '@mapEditor/views/commandEditors/editorEnvironment.tsx';
import { FilePicker } from '@mapEditor/views/files/FilePicker.tsx';
import { type FileSource } from '@mapEditor/core/files/fileChoices.ts';
import { ActorCharacterPicker } from '@boards/actors/ActorCharacterPicker.tsx';
import { type ActorTabProps } from '@boards/actors/actorTabProps.ts';

/**
 * Where side-view battlers are listed from.
 */
const SV_ACTORS: FileSource = { kind: 'image', folder: 'sv_actors' };

/**
 * The actor's name, nickname and profile, and the three pictures that show it: the face, the walking sprite and the
 * side-view battler. The profile is previewed the way the status screen draws it, text codes and all, once there is one
 * to preview.
 * @param {ActorTabProps} props The actor and how to change it.
 * @returns {React.JSX.Element} The tab.
 */
const ActorProfileTab = (props: ActorTabProps) =>
{
  const { actor, patch } = props;
  const { api } = useEditorEnvironment();

  return (
    <Stack spacing={2}>
      <BoardSectionCard title={'Identity'}>
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={6}>
              <TextField
                label={'Name'}
                value={actor.name}
                onChange={(event: ChangeEvent<HTMLInputElement>) => patch({ name: event.target.value })}
                size={'small'}
                fullWidth
              />
            </Grid>
            <Grid size={6}>
              <TextField
                label={'Nickname'}
                helperText={'Shown beside the name on the status screen.'}
                value={actor.nickname}
                onChange={(event: ChangeEvent<HTMLInputElement>) => patch({ nickname: event.target.value })}
                size={'small'}
                fullWidth
              />
            </Grid>
          </Grid>
          <TextField
            label={'Profile'}
            helperText={'Shown at the bottom of the status screen.'}
            value={actor.profile}
            onChange={(event: ChangeEvent<HTMLInputElement>) => patch({ profile: event.target.value })}
            size={'small'}
            fullWidth
            multiline
            minRows={2}
          />
          {actor.profile.trim() === ''
            ? null
            : <MessagePreview text={actor.profile}/>}
        </Stack>
      </BoardSectionCard>

      <BoardSectionCard title={'Pictures'}>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant={'subtitle2'} color={'text.secondary'}>Face</Typography>
              <FacePicker
                faceName={actor.faceName}
                faceIndex={actor.faceIndex}
                onChange={(faceName, faceIndex) => patch({ faceName, faceIndex })}
                clearLabel={'Remove face'}
              />
            </Box>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant={'subtitle2'} color={'text.secondary'}>Walking sprite</Typography>
              <ActorCharacterPicker
                characterName={actor.characterName}
                characterIndex={actor.characterIndex}
                onChange={(characterName, characterIndex) => patch({ characterName, characterIndex })}
              />
            </Box>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant={'subtitle2'} color={'text.secondary'}>Battler</Typography>
              <FilePicker
                label={'Side-view battler'}
                value={actor.battlerName}
                source={SV_ACTORS}
                api={api}
                onChange={(battlerName) => patch({ battlerName })}
              />
            </Box>
          </Grid>
        </Grid>
      </BoardSectionCard>
    </Stack>
  );
};

export { ActorProfileTab };
