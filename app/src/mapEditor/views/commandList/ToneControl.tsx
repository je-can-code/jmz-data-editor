import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Slider, Stack, Typography } from '@mui/material';
import type { MapEditorApi } from '../../core/api/MapEditorApi.ts';
import type { RmmzTileset } from '../../core/model/rmmzTypes.ts';
import { captureAreaStamp } from '../../core/stamps/stamp.ts';
import { NO_TONE, toneImage, type Tone } from '../../core/tone/toneMath.ts';
import { presetNamed, readTone, TONE_CHANNELS, TONE_PRESETS, withChannel } from '../../core/tone/tonePresets.ts';
import { previewArea, samplePicture, sampleWindow, TONE_PREVIEW_CELL, TONE_PREVIEW_SIZE } from '../../core/tone/tonePreviewSources.ts';
import { projectImagesFor } from '../../render/projectImages.ts';
import { drawStampThumbnail, thumbnailCharacters } from '../../render/stampThumbnail.ts';
import { settleWhileCurrent } from '../commandEditors/editorEnvironment.tsx';
import { TonePreviewContext, type TonePreviewMap } from './commandListResources.ts';
import { CommitTextField } from './CommitTextField.tsx';
import type { FieldControlProps } from './FieldControl.tsx';

/**
 * A picture before any tone: its size, and its pixels, four numbers to a pixel, as a canvas holds them.
 */
type UntonedPicture = {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
};

/**
 * Draws the part of the map around an event as the game shows it, over black, for a tone's preview to tint: its tiles
 * on the four tile layers and the events standing there, as the Stamps panel draws a piece of a map.
 * @param {MapEditorApi} api Where the tileset's sheets and the events' characters load from.
 * @param {TonePreviewMap} around The map, the event's tile.
 * @param {RmmzTileset} tileset The map's tileset.
 * @returns {Promise<UntonedPicture | null>} The picture, or null where the page cannot draw on a canvas.
 */
const drawMapAround = async (api: MapEditorApi, around: TonePreviewMap, tileset: RmmzTileset): Promise<UntonedPicture | null> =>
{
  const area = previewArea(around.cell, around.map);
  const stamp = captureAreaStamp(around.map, area, 'auto', tileset.mode, 'tone-preview');
  const canvas = document.createElement('canvas');
  canvas.width = area.width * TONE_PREVIEW_CELL;
  canvas.height = area.height * TONE_PREVIEW_CELL;
  const context = canvas.getContext('2d');
  if (stamp === null || context === null)
  {
    return null;
  }

  // the sheets load through the window's shared image cache, so a map already drawn costs nothing here.
  const images = projectImagesFor(api);
  const names = thumbnailCharacters(stamp);
  const [ sheets, characters ] = await Promise.all([
    images.tilesetSheets(tileset),
    Promise.all(names.map(name => images.image('characters', name))),
  ]);

  // the game's screen is black wherever nothing is drawn, so a tone darkening it shows over black there too.
  context.fillStyle = '#000000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const art = { sheets, characters: new Map(names.map((name, index) => [ name, characters[index] ])) };
  drawStampThumbnail(context, stamp, art, TONE_PREVIEW_CELL);
  return { width: canvas.width, height: canvas.height, pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
};

/**
 * Reads the picture a tone's preview tints: for a window's colour, a sample window's back; for a tint, the map around
 * the event once its tileset and sheets have loaded, nothing while they load, and a sample scene where the list is on
 * no map, such as a common event's.
 * @param {MapEditorApi | null} api Where the map's images load from.
 * @param {boolean} forWindow Whether the tone is a window's colour.
 * @returns {UntonedPicture | null} The picture, or null while the map's images load.
 */
const useUntonedPicture = (api: MapEditorApi | null, forWindow: boolean): UntonedPicture | null =>
{
  const around = useContext(TonePreviewContext);
  const [ drawn, setDrawn ] = useState<{ around: TonePreviewMap; picture: UntonedPicture | null } | null>(null);
  const tileset = around === null ? null : around.tileset;
  const drawsMap = forWindow === false && api !== null && around !== null && tileset !== null;

  // the map is drawn again only when the event moves or another map or tileset is shown.
  useEffect(() =>
  {
    if (forWindow || api === null || around === null || tileset === null)
    {
      return undefined;
    }

    return settleWhileCurrent(drawMapAround(api, around, tileset), picture => setDrawn({ around, picture }));
  }, [ forWindow, api, around, tileset ]);

  // the samples are drawn once, here rather than from anything of RPG Maker's.
  const sample = useMemo(() =>
  {
    const { width, height } = TONE_PREVIEW_SIZE;
    const pixels = forWindow ? sampleWindow(width, height) : samplePicture(width, height);
    return { width, height, pixels };
  }, [ forWindow ]);

  if (drawsMap === false)
  {
    return sample;
  }

  return drawn !== null && drawn.around === around
    ? drawn.picture
    : null;
};

/**
 * Draws the lines of a sample window over its toned back, untoned, as the game draws a window's frame and words: a
 * light frame, and three bars standing for lines of words.
 * @param {CanvasRenderingContext2D} context Where to draw.
 * @param {number} width The window's width.
 * @param {number} height The window's height.
 */
const drawWindowFrame = (context: CanvasRenderingContext2D, width: number, height: number): void =>
{
  context.strokeStyle = 'rgba(236, 236, 236, 0.95)';
  context.lineWidth = 3;
  context.strokeRect(2, 2, width - 4, height - 4);
  context.fillStyle = 'rgba(255, 255, 255, 0.9)';
  [ 0.24, 0.46, 0.68 ].forEach((y, index) => context.fillRect(20, height * y, width * (0.7 - index * 0.15), 10));
};

/**
 * Shows a picture as the game draws it under a tone. A window's colour has no gray, so its gray is left out of the
 * toning whatever the fourth number holds. The toning runs at most once a frame, however fast a slider moves: a frame
 * not drawn yet gives way to the newest tone.
 * @param {{ picture: UntonedPicture | null, tone: Tone, forWindow: boolean }} props The picture, the tone, and whether
 * it is a window's colour.
 * @returns {React.JSX.Element} The preview.
 */
const TonePreview = (props: { readonly picture: UntonedPicture | null; readonly tone: Tone; readonly forWindow: boolean }) =>
{
  const { picture, tone, forWindow } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() =>
  {
    const canvas = canvasRef.current;
    const context = canvas === null ? null : canvas.getContext('2d');
    if (picture === null || context === null)
    {
      return undefined;
    }

    const frame = requestAnimationFrame(() =>
    {
      const toned = context.createImageData(picture.width, picture.height);
      const applied: Tone = forWindow ? [ tone[0], tone[1], tone[2], 0 ] : tone;
      toneImage(picture.pixels, applied, toned.data);
      context.putImageData(toned, 0, 0);
      if (forWindow)
      {
        drawWindowFrame(context, picture.width, picture.height);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [ picture, tone, forWindow ]);

  const { width, height } = picture ?? TONE_PREVIEW_SIZE;
  return (
    <Box
      component={'canvas'}
      ref={canvasRef}
      width={width}
      height={height}
      data-testid={'tone-preview'}
      sx={{ display: 'block', flex: 'none', width, height, bgcolor: '#000000', borderRadius: 1, border: 1, borderColor: 'divider' }}
    />
  );
};

/**
 * Edits a tone as MZ's tint dialogs do: a slider and a number for red, green and blue, from -255 to 255, and for gray,
 * from 0 to 255; MZ's own buttons for its five tones; and a preview showing the tone as the game draws it. Dragging a
 * slider redraws the preview as it moves and writes the tone once, on letting go, so a drag lands in the history as one
 * step. A window's colour has no gray, so it offers red, green and blue alone and never changes the fourth number.
 * @param {FieldControlProps} props The control's props.
 * @returns {React.JSX.Element} The control.
 */
const ToneControl = (props: FieldControlProps) =>
{
  const { field, value, onChange, api } = props;
  const withGray = field.noGray !== true;
  const stored = readTone(value, readTone(field.default, NO_TONE));
  const [ dragged, setDragged ] = useState<Tone | null>(null);
  const shown = dragged ?? stored;
  const picture = useUntonedPicture(api, withGray === false);
  const channels = withGray ? TONE_CHANNELS : TONE_CHANNELS.slice(0, 3);
  const picked = presetNamed(shown);

  /**
   * Writes a tone, letting go of any drag.
   * @param {Tone} tone The tone.
   */
  const commit = (tone: Tone) =>
  {
    setDragged(null);
    onChange([ ...tone ]);
  };

  return (
    <Box>
      <Box sx={{ typography: 'caption', color: 'text.secondary', mb: 0.5 }}>{field.label}</Box>
      <Stack direction={'row'} spacing={2} alignItems={'flex-start'} useFlexGap flexWrap={'wrap'}>
        <TonePreview picture={picture} tone={shown} forWindow={withGray === false}/>
        <Stack spacing={0.5} sx={{ flex: 1, minWidth: 260 }}>
          {withGray && (
            <Stack direction={'row'} spacing={0.5} useFlexGap flexWrap={'wrap'}>
              {TONE_PRESETS.map(preset => (
                <Button
                  key={preset.name}
                  size={'small'}
                  variant={picked === preset.name ? 'contained' : 'outlined'}
                  onClick={() => commit(preset.tone)}
                >
                  {preset.name}
                </Button>
              ))}
            </Stack>
          )}
          {channels.map((channel, index) => (
            <Stack key={channel.name} direction={'row'} spacing={1.5} alignItems={'center'}>
              <Typography variant={'caption'} sx={{ width: 40, flex: 'none' }}>{channel.name}</Typography>
              <Slider
                size={'small'}
                min={channel.min}
                max={channel.max}
                value={shown[index]}
                aria-label={channel.name}
                onChange={(_event, next) => setDragged(withChannel(shown, index, next as number))}
                onChangeCommitted={(_event, next) => commit(withChannel(stored, index, next as number))}
              />
              <CommitTextField
                type={'number'}
                size={'small'}
                value={String(shown[index])}
                sx={{ width: 84, flex: 'none' }}
                slotProps={{ htmlInput: { 'min': channel.min, 'max': channel.max, 'aria-label': `${channel.name} amount` } }}
                onCommit={text =>
                {
                  const typed = Number(text);
                  if (text.trim() !== '' && Number.isFinite(typed))
                  {
                    commit(withChannel(stored, index, typed));
                  }
                }}
              />
            </Stack>
          ))}
        </Stack>
      </Stack>
    </Box>
  );
};

export { ToneControl };
