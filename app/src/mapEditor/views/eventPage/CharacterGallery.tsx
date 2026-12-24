import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';
import {
  chosenRowOf,
  galleryLabel,
  galleryRows,
  isChosenCharacter,
  type GalleryCharacter,
  type GalleryRow,
} from '../../core/eventPage/characterGallery.ts';
import { ProjectImages } from '../../render/projectImages.ts';
import { matchingSheets } from '../commandEditors/FacePicker.tsx';
import { useEditorEnvironment } from '../commandEditors/editorEnvironment.tsx';
import { CharacterCell, useCharacterSheetImage } from './characterSheetParts.tsx';

/**
 * How big each character draws: a standard 48 pixel frame at its own size, so the pixel art stays crisp.
 */
const GALLERY_CHARACTER_PX = 48;

/**
 * The room each character takes across and down: its picture, the border that marks the chosen one, and a small gap.
 */
const GALLERY_PITCH_PX = 54;

/**
 * The border around each character, which shows on the chosen one.
 */
const GALLERY_BORDER_PX = 2;

/**
 * How tall the gallery stands before it scrolls.
 */
const GALLERY_HEIGHT_PX = 360;

/**
 * How many characters sit across a row when the gallery has no width to measure; six fit the event page's column.
 */
const DEFAULT_COLUMNS = 6;

/**
 * The fewest characters a row holds: a sheet of eight lays out four across, so a row is never narrower than that.
 */
const MIN_COLUMNS = 4;

/**
 * The width kept free at the right for the gallery's scrollbar, so a full row never runs under it.
 */
const SCROLLBAR_ROOM_PX = 16;

/**
 * Counts how many characters fit across the gallery, measured from its width and counted again whenever that width
 * changes. A box with no width to measure counts {@link DEFAULT_COLUMNS}, and no count falls below {@link MIN_COLUMNS}.
 * @param {React.RefObject<HTMLDivElement | null>} ref The gallery's box.
 * @returns {number | null} How many characters fit across a row, or null until the box has been measured once.
 */
const useGalleryColumns = (ref: React.RefObject<HTMLDivElement | null>): number | null =>
{
  const [ columns, setColumns ] = useState<number | null>(null);
  useLayoutEffect(() =>
  {
    const element = ref.current;
    if (element === null)
    {
      return undefined;
    }

    const measure = () =>
    {
      // a box that has not been laid out yet measures zero wide, which says nothing about how many fit.
      const width = element.clientWidth;
      if (width > 0)
      {
        setColumns(Math.max(MIN_COLUMNS, Math.floor((width - SCROLLBAR_ROOM_PX) / GALLERY_PITCH_PX)));
        return;
      }

      // keep a count measured before, and start from the default when there is none.
      setColumns(counted => counted ?? DEFAULT_COLUMNS);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () =>
    {
      observer.disconnect();
    };
  }, [ ref ]);

  return columns;
};

/**
 * What every row of the gallery shares: the rows themselves, the character already chosen, the gallery's own image
 * cache, and what a pick does.
 */
type GalleryRowData = {
  readonly rows: readonly GalleryRow[];
  readonly characterName: string;
  readonly characterIndex: number;
  readonly images: ProjectImages | null;
  readonly onPick: (characterName: string, characterIndex: number) => void;
};

/**
 * One character in the gallery, standing and facing down, as a button that picks it. Its sheet loads only once its
 * row scrolls into view, through the gallery's own image cache.
 * @param {{ character: GalleryCharacter, chosen: boolean, images: ProjectImages | null, onPick: (characterName: string, characterIndex: number) => void }} props
 * The character, whether it is the one already chosen, the cache its sheet loads through, and what a pick does.
 * @returns {React.JSX.Element} The button.
 */
const GalleryCharacterButton = (props: {
  character: GalleryCharacter;
  chosen: boolean;
  images: ProjectImages | null;
  onPick: (characterName: string, characterIndex: number) => void;
}) =>
{
  const { character, chosen, images, onPick } = props;
  const { characterName, characterIndex } = character;
  const sheet = useCharacterSheetImage(characterName, images);
  const label = galleryLabel(character);
  return (
    <Box
      component={'button'}
      type={'button'}
      title={label}
      aria-label={label}
      aria-pressed={chosen}
      onClick={() => onPick(characterName, characterIndex)}
      sx={{
        p: 0,
        lineHeight: 0,
        cursor: 'pointer',
        bgcolor: 'transparent',
        border: GALLERY_BORDER_PX,
        borderStyle: 'solid',
        borderRadius: 1,
        borderColor: chosen ? 'primary.main' : 'transparent',
      }}
    >
      {/* down, standing, is the pose MZ's own picker shows a character at rest with. */}
      <CharacterCell sheet={sheet} characterName={characterName} characterIndex={characterIndex} direction={2} pattern={1}
        size={GALLERY_CHARACTER_PX}/>
    </Box>
  );
};

/**
 * One row of the gallery, as the list draws it. It lives outside the gallery so the list keeps the same row across
 * every redraw, rather than building its characters, and loading their sheets, all over again.
 * @param {ListChildComponentProps<GalleryRowData>} props Which row, where the list places it, and what the rows share.
 * @returns {React.JSX.Element} The row.
 */
const GalleryRowView = (props: ListChildComponentProps<GalleryRowData>) =>
{
  const { index, style, data } = props;
  const { rows, characterName, characterIndex, images, onPick } = data;
  return (
    <Box style={style} sx={{ display: 'flex', gap: `${GALLERY_PITCH_PX - GALLERY_CHARACTER_PX - GALLERY_BORDER_PX * 2}px` }}>
      {rows[index].map(character => (
        <GalleryCharacterButton
          key={galleryLabel(character)}
          character={character}
          chosen={isChosenCharacter(character, characterName, characterIndex)}
          images={images}
          onPick={onPick}
        />
      ))}
    </Box>
  );
};

/**
 * What the character gallery takes.
 */
type CharacterGalleryProps = {
  readonly sheets: readonly string[];
  readonly characterName: string;
  readonly characterIndex: number;
  readonly onPick: (characterName: string, characterIndex: number) => void;
  readonly onClose: () => void;
};

/**
 * Every character sheet at once, each character standing and facing down, under a box that narrows the sheets by
 * name; one click on a character picks its sheet and the character together, and Escape in the box asks to close.
 * A project can hold well over a thousand sheets, so only the rows in view are drawn, and their sheets loaded, as the
 * gallery scrolls. They load through an image cache of the gallery's own that goes when the gallery does, so a long
 * browse never fills the window's shared cache. The gallery scrolls on its own and keeps the mouse wheel to itself, so
 * browsing never scrolls the page behind it, and it opens on the character already chosen.
 * @param {CharacterGalleryProps} props The sheets, the character already chosen, and what a pick and a close do.
 * @returns {React.JSX.Element} The gallery.
 */
const CharacterGallery = (props: CharacterGalleryProps) =>
{
  const { sheets, characterName, characterIndex, onPick, onClose } = props;
  const { api } = useEditorEnvironment();
  const [ query, setQuery ] = useState('');
  const boxRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<FixedSizeList<GalleryRowData> | null>(null);
  const columns = useGalleryColumns(boxRef);

  // the gallery's own cache, made once per server; it goes when the gallery folds away, and its sheets with it.
  const images = useMemo(() => (api === null ? null : new ProjectImages(api)), [ api ]);

  // the rows wait for the first measure, so the list is laid out once, at the width it will actually be.
  const rows = useMemo(
    () => (columns === null ? [] : galleryRows(matchingSheets(sheets, query), columns)),
    [ sheets, query, columns ],
  );
  const rowData = useMemo<GalleryRowData>(
    () => ({ rows, characterName, characterIndex, images, onPick }),
    [ rows, characterName, characterIndex, images, onPick ],
  );

  // the list reads this only as it first appears: the chosen character's row, with the row above it for context.
  const openingOffset = Math.max(0, chosenRowOf(rows, characterName, characterIndex) - 1) * GALLERY_PITCH_PX;

  return (
    <Box ref={boxRef} sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
      <TextField
        autoFocus
        size={'small'}
        sx={{ width: '100%', maxWidth: 260 }}
        label={'Find a character'}
        value={query}
        onChange={event =>
        {
          // a narrower list starts again from its top, so its first matches are what shows.
          setQuery(event.target.value);
          listRef.current?.scrollTo(0);
        }}
        onKeyDown={event =>
        {
          // let Escape fold the gallery away, as it closes the face gallery and the command search.
          if (event.key === 'Escape')
          {
            event.preventDefault();
            onClose();
          }
        }}
      />
      {columns !== null && rows.length === 0
        ? <Typography variant={'body2'} color={'text.secondary'} sx={{ p: 1 }}>No character matches.</Typography>
        : null}
      {/* the list stays mounted through a search that matches nothing, so the next one still starts from the top. */}
      {columns !== null
        ? (
          <FixedSizeList
            ref={listRef}
            height={Math.min(GALLERY_HEIGHT_PX, rows.length * GALLERY_PITCH_PX)}
            width={'100%'}
            itemCount={rows.length}
            itemSize={GALLERY_PITCH_PX}
            itemData={rowData}
            overscanCount={2}
            initialScrollOffset={openingOffset}
            style={{ overscrollBehavior: 'contain' }}
          >
            {GalleryRowView}
          </FixedSizeList>
        )
        : null}
    </Box>
  );
};

export { CharacterGallery };
export type { CharacterGalleryProps };
