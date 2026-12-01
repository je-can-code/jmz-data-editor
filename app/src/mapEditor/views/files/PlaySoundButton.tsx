import React from 'react';
import { IconButton, Tooltip } from '@mui/material';
import { PlayArrow } from '@mui/icons-material';
import type { MapEditorApi } from '../../core/api/MapEditorApi.ts';
import { isAudioFolder, NO_FILE } from '../../core/files/fileChoices.ts';
import type { SoundPlayer } from '../commandList/commandListResources.ts';

/**
 * What a play button takes: the server, the sound as it is set, and the player.
 */
type PlaySoundButtonProps = {
  /**
   * The server the sound plays from, or null in a window without one.
   */
  readonly api: MapEditorApi | null;

  /**
   * The sound's folder under audio/.
   */
  readonly folder: string;

  /**
   * The sound's file, without its extension; empty for none.
   */
  readonly name: string;

  /**
   * How loud it plays, from 0 to 100.
   */
  readonly volume: number;

  /**
   * How fast and high it plays, where 100 is as recorded.
   */
  readonly pitch: number;

  /**
   * Plays the preview.
   */
  readonly playSound: SoundPlayer;
};

/**
 * Plays a sound as the game would, at its volume and pitch. It is offered only once the sound names a file in an
 * audio folder and the window has a server to play it from.
 * @param {PlaySoundButtonProps} props The button's props.
 * @returns {React.JSX.Element} The button.
 */
const PlaySoundButton = (props: PlaySoundButtonProps) =>
{
  const { api, folder, name, volume, pitch, playSound } = props;
  const playable = api !== null && name !== NO_FILE && isAudioFolder(folder);

  // a sound with nowhere to play from gets a greyed-out button that does nothing.
  const play = playable
    ? () => playSound(api.audioUrl(folder, name), { volume, pitch })
    : undefined;

  return (
    <Tooltip title={'Play'}>
      <span>
        <IconButton aria-label={'Play sound'} disabled={playable === false} onClick={play}>
          <PlayArrow/>
        </IconButton>
      </span>
    </Tooltip>
  );
};

export { PlaySoundButton };
export type { PlaySoundButtonProps };
