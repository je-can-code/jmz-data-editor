import React, { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import type { TextureImage } from '../../core/renderer/MapRenderer.ts';
import { sheetGrid } from '../../core/eventPage/eventImage.ts';
import { drawCharacterFrame } from '../../render/characterCanvas.ts';
import { projectImagesFor, type ProjectImages } from '../../render/projectImages.ts';
import { settleWhileCurrent, useEditorEnvironment } from '../commandEditors/editorEnvironment.tsx';

/**
 * The pieces every character-sheet picker is built from: listing the sheets, loading one, drawing one of its
 * characters, and browsing a sheet's characters. The event page's graphic picker and the data editor's actor sprite
 * picker both draw from here, so a sheet looks and picks the same wherever it is chosen.
 */

/**
 * How big each picking cell of a sheet draws, in CSS pixels.
 */
const CHARACTER_CELL_SIZE = 56;

/**
 * Lists the sheets in {@code img/characters}, for a sheet picker.
 * @returns {readonly string[] | null} The sheets, or null until listed or without a server that can list them.
 */
const useCharacterSheetNames = (): readonly string[] | null =>
{
  const { api } = useEditorEnvironment();
  const [ names, setNames ] = useState<readonly string[] | null>(null);
  useEffect(() => settleWhileCurrent(api?.listImages?.('characters'), setNames), [ api ]);
  return names;
};

/**
 * Loads one character sheet, through the window's shared image cache unless the caller hands over a cache of its own.
 * @param {string} characterName The sheet's name, or an empty string for none.
 * @param {ProjectImages | null} images A cache of the caller's own, like the character gallery's, or null for the
 * window's shared one.
 * @returns {TextureImage | null} The sheet, or null while it is missing, loading or not asked for.
 */
const useCharacterSheetImage = (characterName: string, images: ProjectImages | null = null): TextureImage | null =>
{
  const { api } = useEditorEnvironment();
  const [ loaded, setLoaded ] = useState<{ name: string; image: TextureImage | null } | null>(null);
  useEffect(() =>
  {
    if (api === null || characterName === '')
    {
      return undefined;
    }

    // load through the caller's own cache when it has one, so sheets it only browsed past never fill the window's.
    const source = images ?? projectImagesFor(api);
    return settleWhileCurrent(source.image('characters', characterName), image => setLoaded({ name: characterName, image }));
  }, [ api, characterName, images ]);

  return loaded !== null && loaded.name === characterName
    ? loaded.image
    : null;
};

/**
 * One still frame of a character sheet, drawn into its own canvas: a live preview of the character chosen, and each
 * cell of the sheet browser showing the character that sits there.
 * @param {{ sheet: TextureImage | null, characterName: string, characterIndex: number, direction: number, pattern: number, size: number }} props
 * The loaded sheet, the cell to show, and how big to draw it in CSS pixels.
 * @returns {React.JSX.Element} The picture.
 */
const CharacterCell = (props: {
  sheet: TextureImage | null;
  characterName: string;
  characterIndex: number;
  direction: number;
  pattern: number;
  size: number;
}) =>
{
  const { sheet, characterName, characterIndex, direction, pattern, size } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() =>
  {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d') ?? null;
    if (canvas === null || context === null)
    {
      return;
    }

    // drawn at the screen's pixel density, so a small picture stays sharp.
    const scale = canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1;
    canvas.width = Math.round(size * scale);
    canvas.height = Math.round(size * scale);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    drawCharacterFrame(context, sheet, { tileId: 0, characterName, characterIndex, direction, pattern }, 0, 0, canvas.width);
  }, [ sheet, characterName, characterIndex, direction, pattern, size ]);

  return (
    <Box component={'canvas'} ref={canvasRef}
      sx={{ width: size, height: size, flexShrink: 0, display: 'block', bgcolor: 'action.hover', borderRadius: 0.5 }}/>
  );
};

/**
 * Browses one character sheet: its cells, laid out the way {@link sheetGrid} says to, each picking that character
 * when clicked.
 * @param {{ characterName: string, sheet: TextureImage | null, selectedIndex: number, selected: boolean, onPick: (cellIndex: number) => void }} props
 * The sheet being browsed, its loaded image, which cell reads as selected, and what to do when one is picked.
 * @returns {React.JSX.Element} The grid.
 */
const CharacterSheetGrid = (props: {
  characterName: string;
  sheet: TextureImage | null;
  selectedIndex: number;
  selected: boolean;
  onPick: (cellIndex: number) => void;
}) =>
{
  const { characterName, sheet, selectedIndex, selected, onPick } = props;
  const grid = sheetGrid(characterName);
  const cells = grid.big ? 1 : grid.columns * grid.rows;
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${grid.columns}, ${CHARACTER_CELL_SIZE}px)`, gap: 0.5 }}>
      {Array.from({ length: cells }, (_unused, cellIndex) => (
        <Box key={cellIndex} component={'button'} type={'button'} aria-label={`${characterName} ${cellIndex + 1}`}
          onClick={() => onPick(cellIndex)}
          sx={{
            p: 0,
            cursor: 'pointer',
            bgcolor: 'transparent',
            border: 2,
            borderRadius: 1,
            borderColor: selected && cellIndex === selectedIndex ? 'primary.main' : 'transparent',
          }}
        >
          {/* down, standing, is the pose MZ's own picker shows a character at rest with. */}
          <CharacterCell sheet={sheet} characterName={characterName} characterIndex={cellIndex} direction={2} pattern={1} size={CHARACTER_CELL_SIZE}/>
        </Box>
      ))}
    </Box>
  );
};

export {
  CharacterCell,
  CharacterSheetGrid,
  useCharacterSheetImage,
  useCharacterSheetNames,
};
