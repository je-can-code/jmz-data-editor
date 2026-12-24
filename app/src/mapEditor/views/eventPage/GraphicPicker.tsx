import React, { useEffect, useState } from 'react';
import { Box, Button, TextField, Typography } from '@mui/material';
import type { TextureImage } from '../../core/renderer/MapRenderer.ts';
import { galleryLabel } from '../../core/eventPage/characterGallery.ts';
import {
  DIRECTION_OPTIONS,
  eventImageMode,
  PATTERN_OPTIONS,
  tileGridCell,
  TILE_SHEET_COLUMNS,
  TILE_SHEET_ROWS,
  TILE_SHEET_TABS,
  withCharacter,
  withDirection,
  withNoImage,
  withPattern,
  withTile,
  type EventImageMode,
  type TileSheetTab,
} from '../../core/eventPage/eventImage.ts';
import type { RmmzEventImage, RmmzTileset } from '../../core/model/rmmzTypes.ts';
import { projectImagesFor } from '../../render/projectImages.ts';
import { TileThumb } from '../../workspace/panels/palette/TileThumb.tsx';
import { settleWhileCurrent, useEditorEnvironment } from '../commandEditors/editorEnvironment.tsx';
import { EditorStack, FieldRow, NumberField, SelectField } from '../commandEditors/editorFields.tsx';
import { CharacterGallery } from './CharacterGallery.tsx';
import {
  CharacterCell,
  CharacterSheetGrid,
  useCharacterSheetImage,
  useCharacterSheetNames,
} from './characterSheetParts.tsx';

/**
 * How big the live preview and each tile cell draw, in CSS pixels; a character cell's size lives with the other
 * character-sheet parts.
 */
const PREVIEW_SIZE = 72;
const TILE_CELL_SIZE = 28;

/**
 * Loads a tileset's nine sheets, through the window's shared image cache.
 * @param {RmmzTileset | null} tileset The tileset, or null for none.
 * @returns {readonly (TextureImage | null)[] | null} The sheets in RMMZ order, or null while they load.
 */
const useTilesetSheetImages = (tileset: RmmzTileset | null): readonly (TextureImage | null)[] | null =>
{
  const { api } = useEditorEnvironment();
  const [ loaded, setLoaded ] = useState<{ id: number; sheets: readonly (TextureImage | null)[] } | null>(null);
  useEffect(() =>
  {
    if (api === null || tileset === null)
    {
      return undefined;
    }

    return settleWhileCurrent(projectImagesFor(api).tilesetSheets(tileset), sheets => setLoaded({ id: tileset.id, sheets }));
  }, [ api, tileset ]);

  return loaded !== null && tileset !== null && loaded.id === tileset.id
    ? loaded.sheets
    : null;
};

/**
 * Browses one of the tileset's B to E sheets: a tab per sheet, and the chosen one's full grid, each cell picking
 * that tile when clicked.
 * @param {{ tileset: RmmzTileset, sheets: readonly (TextureImage | null)[] | null, value: number, onPick: (tileId: number) => void }} props
 * The tileset, its loaded sheets, the tile reading as selected, and what to do when one is picked.
 * @returns {React.JSX.Element} The tabs and the grid.
 */
const TileSheetPicker = (props: {
  tileset: RmmzTileset;
  sheets: readonly (TextureImage | null)[] | null;
  value: number;
  onPick: (tileId: number) => void;
}) =>
{
  const { sheets, value, onPick } = props;
  const [ tab, setTab ] = useState<TileSheetTab>(() => TILE_SHEET_TABS.find(each => value >= each.base && value < each.base + 256) ?? TILE_SHEET_TABS[0]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <FieldRow>
        {TILE_SHEET_TABS.map(candidate => (
          <Button key={candidate.label} size={'small'} variant={candidate.label === tab.label ? 'contained' : 'outlined'}
            onClick={() => setTab(candidate)}>
            {candidate.label}
          </Button>
        ))}
      </FieldRow>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${TILE_SHEET_COLUMNS}, ${TILE_CELL_SIZE}px)`, gap: '1px', maxHeight: 360, overflowY: 'auto' }}>
        {Array.from({ length: TILE_SHEET_COLUMNS * TILE_SHEET_ROWS }, (_unused, index) =>
        {
          const column = index % TILE_SHEET_COLUMNS;
          const row = Math.floor(index / TILE_SHEET_COLUMNS);
          const tileId = tileGridCell(tab, column, row);
          return (
            <Box key={tileId} component={'button'} type={'button'} aria-label={`Tile ${tileId}`} onClick={() => onPick(tileId)}
              sx={{ p: 0, cursor: 'pointer', bgcolor: 'transparent', border: 1, borderColor: tileId === value ? 'primary.main' : 'transparent' }}
            >
              <TileThumb sheets={sheets} tileId={tileId} size={TILE_CELL_SIZE}/>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

/**
 * Draws the live preview above the picker: the way the engine would actually draw the page right now, never the
 * sheet or cell currently being browsed.
 * @param {{ mode: EventImageMode, value: RmmzEventImage, previewSheet: TextureImage | null, tilesetSheets: readonly (TextureImage | null)[] | null }} props
 * The current mode, the page's image, and the loaded sheets each mode draws from.
 * @returns {React.JSX.Element} The preview.
 */
const GraphicPreview = (props: {
  mode: EventImageMode;
  value: RmmzEventImage;
  previewSheet: TextureImage | null;
  tilesetSheets: readonly (TextureImage | null)[] | null;
}) =>
{
  const { mode, value, previewSheet, tilesetSheets } = props;
  if (mode === 'none')
  {
    return (
      <Box sx={{
        width: PREVIEW_SIZE,
        height: PREVIEW_SIZE,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
      }}
      >
        <Typography variant={'caption'} color={'text.secondary'}>No image</Typography>
      </Box>
    );
  }

  if (mode === 'tile')
  {
    return <TileThumb sheets={tilesetSheets} tileId={value.tileId} size={PREVIEW_SIZE}/>;
  }

  return (
    <CharacterCell sheet={previewSheet} characterName={value.characterName} characterIndex={value.characterIndex}
      direction={value.direction} pattern={value.pattern} size={PREVIEW_SIZE}/>
  );
};

/**
 * Shows the tile half of the picker: the full B to E browser once the map's tileset is known, or a typed tile id
 * while it is not.
 * @param {{ tileset: RmmzTileset | null, sheets: readonly (TextureImage | null)[] | null, value: number, onPick: (tileId: number) => void }} props
 * The tileset, its loaded sheets, the tile reading as selected, and what to do when one is picked.
 * @returns {React.JSX.Element} The fallback field or the browser.
 */
const TilePanel = (props: {
  tileset: RmmzTileset | null;
  sheets: readonly (TextureImage | null)[] | null;
  value: number;
  onPick: (tileId: number) => void;
}) =>
{
  const { tileset, sheets, value, onPick } = props;
  if (tileset === null)
  {
    return <NumberField label={'Tile id'} value={value} min={0} onChange={onPick}/>;
  }

  return <TileSheetPicker tileset={tileset} sheets={sheets} value={value} onPick={onPick}/>;
};

/**
 * What the character half of the picker takes.
 */
type CharacterChooserProps = {
  /**
   * The page's image, exactly as RMMZ stores it.
   */
  readonly value: RmmzEventImage;

  /**
   * Hands back the image after a character is picked.
   */
  readonly onChange: (value: RmmzEventImage) => void;

  /**
   * Every sheet in img/characters, or null when no server can list the folder.
   */
  readonly sheetNames: readonly string[] | null;

  /**
   * Whether the character gallery is unfolded.
   */
  readonly galleryOpen: boolean;

  /**
   * Unfolds the gallery, or folds it away.
   */
  readonly onGalleryOpen: (open: boolean) => void;
};

/**
 * Chooses the page's character: the gallery of every sheet while it is unfolded, and while it is not, a button that
 * unfolds it beside the name of the character chosen now. Without a server that lists the characters folder, the
 * sheet's name is typed instead, and its characters are picked from that one sheet's grid.
 * @param {CharacterChooserProps} props The image, what to do with a new one, the sheets, and the gallery's state.
 * @returns {React.JSX.Element} The chooser.
 */
const CharacterChooser = (props: CharacterChooserProps) =>
{
  const { value, onChange, sheetNames, galleryOpen, onGalleryOpen } = props;
  const [ browsingSheet, setBrowsingSheet ] = useState(value.characterName);
  const browsingSheetImage = useCharacterSheetImage(browsingSheet);

  // with no listing to browse, the sheet is named by hand, and clicking a cell of its grid commits it.
  if (sheetNames === null)
  {
    return (
      <>
        <TextField size={'small'} label={'Character sheet'} value={browsingSheet} onChange={event => setBrowsingSheet(event.target.value)}/>
        {browsingSheet === ''
          ? null
          : (
            <CharacterSheetGrid characterName={browsingSheet} sheet={browsingSheetImage}
              selected={value.characterName === browsingSheet} selectedIndex={value.characterIndex}
              onPick={cellIndex => onChange(withCharacter(value, browsingSheet, cellIndex))}/>
          )}
      </>
    );
  }

  if (galleryOpen)
  {
    return (
      <CharacterGallery
        sheets={sheetNames}
        characterName={value.characterName}
        characterIndex={value.characterIndex}
        onPick={(characterName, cellIndex) =>
        {
          // one click settles the sheet and the character together, so the gallery's work is done.
          onChange(withCharacter(value, characterName, cellIndex));
          onGalleryOpen(false);
        }}
        onClose={() => onGalleryOpen(false)}
      />
    );
  }

  const label = galleryLabel(value);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Button size={'small'} variant={'outlined'} onClick={() => onGalleryOpen(true)} sx={{ flexShrink: 0 }}>
        {value.characterName === '' ? 'Choose a character' : 'Change character'}
      </Button>
      {/* name the sheet too, so the file behind the picture can still be found in the folder. */}
      {value.characterName === ''
        ? null
        : <Typography variant={'body2'} color={'text.secondary'} noWrap title={label}>{label}</Typography>}
    </Box>
  );
};

/**
 * What the graphic picker takes: an event page's image, exactly as RMMZ stores it, and the current map's tileset
 * for the tile half of the picker.
 */
type GraphicPickerProps = {
  /**
   * The page's {@code tileId}, {@code characterName}, {@code direction}, {@code pattern} and {@code characterIndex}.
   */
  readonly value: RmmzEventImage;

  /**
   * Hands back the image after every change.
   */
  readonly onChange: (value: RmmzEventImage) => void;

  /**
   * The map's own tileset, for the tile half of the picker; null while it has not loaded, which falls back to a
   * typed tile id.
   */
  readonly tileset: RmmzTileset | null;
};

/**
 * Edits an event page's graphic: a character cut from a sheet in {@code img/characters} ({@code $} and {@code !}
 * sheets read the way RMMZ itself reads them), a tile cut from the map's own tileset (its B to E sheets), or no
 * image at all. Characters are picked from a gallery of every sheet, which unfolds when the character half is chosen
 * and folds away once a character is picked. The live preview above the picker always draws the way the engine draws
 * the page right now, never the sheet or cell being browsed, so it only changes once a pick is actually made.
 * @param {GraphicPickerProps} props The image, what to do with a change, and the map's tileset.
 * @returns {React.JSX.Element} The picker.
 */
const GraphicPicker = (props: GraphicPickerProps) =>
{
  const { value, onChange, tileset } = props;
  const mode = eventImageMode(value);
  const [ panel, setPanel ] = useState<EventImageMode>(mode);

  // a page opened on its character keeps the gallery folded; choosing the character half is what unfolds it.
  const [ galleryOpen, setGalleryOpen ] = useState(false);

  const sheetNames = useCharacterSheetNames();
  const previewSheet = useCharacterSheetImage(value.characterName);
  const tilesetSheets = useTilesetSheetImages(tileset);

  return (
    <EditorStack>
      <FieldRow>
        <GraphicPreview mode={mode} value={value} previewSheet={previewSheet} tilesetSheets={tilesetSheets}/>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Button size={'small'} variant={panel === 'none' ? 'contained' : 'outlined'}
            onClick={() =>
            {
              setPanel('none');
              onChange(withNoImage(value));
            }}
          >
            No image
          </Button>
          <Button size={'small'} variant={panel === 'character' ? 'contained' : 'outlined'}
            onClick={() =>
            {
              setPanel('character');
              setGalleryOpen(true);
            }}
          >
            Character
          </Button>
          <Button size={'small'} variant={panel === 'tile' ? 'contained' : 'outlined'} onClick={() => setPanel('tile')}>
            Tile
          </Button>
        </Box>
      </FieldRow>
      {panel === 'character'
        ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <CharacterChooser value={value} onChange={onChange} sheetNames={sheetNames} galleryOpen={galleryOpen}
              onGalleryOpen={setGalleryOpen}/>
            {value.characterName === ''
              ? null
              : (
                <FieldRow>
                  <SelectField label={'Direction'} value={value.direction} options={DIRECTION_OPTIONS} width={130}
                    onChange={direction => onChange(withDirection(value, direction))}/>
                  <SelectField label={'Pattern'} value={value.pattern} options={PATTERN_OPTIONS} width={140}
                    onChange={pattern => onChange(withPattern(value, pattern))}/>
                </FieldRow>
              )}
          </Box>
        )
        : null}
      {panel === 'tile'
        ? <TilePanel tileset={tileset} sheets={tilesetSheets} value={value.tileId} onPick={tileId => onChange(withTile(value, tileId))}/>
        : null}
    </EditorStack>
  );
};

export { GraphicPicker };
export type { GraphicPickerProps };
