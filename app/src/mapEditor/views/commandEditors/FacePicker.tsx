import React, { useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Collapse, TextField, Typography } from '@mui/material';
import { useEditorEnvironment, useFaceNames } from './editorEnvironment.tsx';
import { DraftTextField, FieldRow, NumberField } from './editorFields.tsx';

/**
 * How many faces a sheet holds across, and down; MZ draws every face sheet as this grid.
 */
const SHEET_COLUMNS = 4;
const SHEET_ROWS = 2;

/**
 * How big the gallery draws a face, border included: small enough for a sheet's eight to sit beside its neighbors,
 * big enough to tell one expression from the next.
 */
const GALLERY_FACE_PX = 48;

/**
 * How tall the gallery stands before it scrolls.
 */
const GALLERY_HEIGHT_PX = 360;

/**
 * The room a sheet takes in the gallery before it is drawn: its four faces across and the gaps between them, then
 * its name above two rows of faces. Sheets out of view are left undrawn, so the scrollbar measures by this.
 */
const SHEET_SIZE_ESTIMATE = `auto ${SHEET_COLUMNS * GALLERY_FACE_PX + 6}px auto ${SHEET_ROWS * GALLERY_FACE_PX + 22}px`;

/**
 * One face, cut from its sheet.
 * @param {{ url: string | null, index: number, size: number }} props The sheet's address, the face and how big to draw it.
 * @returns {React.JSX.Element} The face.
 */
const Face = (props: { url: string | null; index: number; size: number }) =>
{
  const { url, index, size } = props;
  const column = index % SHEET_COLUMNS;
  const row = Math.floor(index / SHEET_COLUMNS);
  return (
    <Box sx={{
      width: size,
      height: size,
      flexShrink: 0,
      borderRadius: 0.5,
      bgcolor: 'action.hover',
      backgroundImage: url === null ? 'none' : `url("${url}")`,
      backgroundSize: `${SHEET_COLUMNS * 100}% ${SHEET_ROWS * 100}%`,
      backgroundPosition: `${(column * 100) / (SHEET_COLUMNS - 1)}% ${(row * 100) / (SHEET_ROWS - 1)}%`,
    }}/>
  );
};

/**
 * Lists the sheets whose names hold what was typed, ignoring case; nothing typed keeps every sheet.
 * @param {readonly string[]} sheets Every sheet.
 * @param {string} query What was typed.
 * @returns {readonly string[]} The sheets that match, in their own order.
 */
const matchingSheets = (sheets: readonly string[], query: string): readonly string[] =>
{
  // compare without case, so typing "rup" finds Rupert's sheets.
  const wanted = query.trim().toLowerCase();
  return sheets.filter(name => name.toLowerCase().includes(wanted));
};

/**
 * What the gallery takes.
 */
type FaceGalleryProps = {
  readonly sheets: readonly string[];
  readonly faceName: string;
  readonly faceIndex: number;
  readonly urlOf: (name: string) => string | null;
  readonly onPick: (faceName: string, faceIndex: number) => void;
  readonly onClose: () => void;
};

/**
 * Every face sheet at once, each with its eight faces, under a box that narrows them by name; one click on a face
 * picks its sheet and the face together. It scrolls on its own and keeps the mouse wheel to itself, so browsing never
 * scrolls the command list behind it, and it opens on the sheet already chosen. A sheet is drawn only once it scrolls
 * into view, so a project's whole folder of faces loads as it is looked at rather than all at once.
 * @param {FaceGalleryProps} props The sheets, the face already chosen, and what a pick and a close do.
 * @returns {React.JSX.Element} The gallery.
 */
const FaceGallery = (props: FaceGalleryProps) =>
{
  const { sheets, faceName, faceIndex, urlOf, onPick, onClose } = props;
  const [ query, setQuery ] = useState('');
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const chosenRef = useRef<HTMLDivElement | null>(null);
  const shown = matchingSheets(sheets, query);

  // open on the sheet already chosen, by scrolling the gallery alone; scrolling it into view would drag the list too.
  useLayoutEffect(() =>
  {
    const scroller = scrollerRef.current;
    const chosen = chosenRef.current;
    if (scroller !== null && chosen !== null)
    {
      scroller.scrollTop = chosen.offsetTop;
    }
  }, []);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <TextField
        autoFocus
        size={'small'}
        sx={{ width: 260 }}
        label={'Find a face sheet'}
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event =>
        {
          // let Escape fold the gallery away, as it closes the command search.
          if (event.key === 'Escape')
          {
            event.preventDefault();
            onClose();
          }
        }}
      />
      <Box
        ref={scrollerRef}
        sx={{
          position: 'relative',
          maxHeight: GALLERY_HEIGHT_PX,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          display: 'flex',
          flexWrap: 'wrap',
          alignContent: 'flex-start',
          gap: 1.5,
          pr: 0.5,
        }}
      >
        {shown.length === 0
          ? <Typography variant={'body2'} color={'text.secondary'} sx={{ p: 1 }}>No sheet matches.</Typography>
          : shown.map(name => (
            <Box
              key={name}
              ref={name === faceName ? chosenRef : undefined}
              role={'group'}
              aria-label={name}
              sx={{ contentVisibility: 'auto', containIntrinsicSize: SHEET_SIZE_ESTIMATE }}
            >
              <Typography variant={'caption'} color={'text.secondary'} noWrap sx={{ display: 'block', maxWidth: SHEET_COLUMNS * GALLERY_FACE_PX }}>
                {name}
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${SHEET_COLUMNS}, ${GALLERY_FACE_PX}px)`, gap: 0.25 }}>
                {Array.from({ length: SHEET_COLUMNS * SHEET_ROWS }, (_, index) =>
                {
                  const isChosen = name === faceName && index === faceIndex;
                  return (
                    <Box
                      key={index}
                      component={'button'}
                      type={'button'}
                      aria-label={`${name} ${index + 1}`}
                      aria-pressed={isChosen}
                      onClick={() => onPick(name, index)}
                      sx={{
                        p: 0,
                        cursor: 'pointer',
                        bgcolor: 'transparent',
                        border: 2,
                        borderRadius: 1,
                        borderColor: isChosen ? 'primary.main' : 'transparent',
                      }}
                    >
                      <Face url={urlOf(name)} index={index} size={GALLERY_FACE_PX - 4}/>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          ))}
      </Box>
    </Box>
  );
};

/**
 * What the face picker takes.
 */
type FacePickerProps = {
  readonly faceName: string;
  readonly faceIndex: number;
  readonly onChange: (faceName: string, faceIndex: number) => void;

  /**
   * What the button that takes the face away reads. A message offers no face as a choice of its own, so by default it
   * reads "No face"; where a face is expected, as on an actor, it can say that it removes one.
   */
  readonly clearLabel?: string;
};

/**
 * Picks a message's face: the current one shown, and a gallery that unfolds beside it holding every sheet in
 * img/faces with its eight faces. Without a server that lists folders, the sheet's name is typed instead.
 * @param {FacePickerProps} props The face and what to do with a new one.
 * @returns {React.JSX.Element} The picker.
 */
const FacePicker = (props: FacePickerProps) =>
{
  const { faceName, faceIndex, onChange, clearLabel = 'No face' } = props;
  const { api } = useEditorEnvironment();
  const sheets = useFaceNames();
  const [ open, setOpen ] = useState(false);
  const urlOf = (name: string) => (api === null || name === '' ? null : api.imageUrl('faces', name));

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box
          component={'button'}
          type={'button'}
          aria-label={faceName === '' ? 'Choose a face' : `Face: ${faceName} ${faceIndex + 1}`}
          onClick={() => setOpen(!open)}
          sx={{ p: 0, border: 1, borderColor: open ? 'primary.main' : 'divider', borderRadius: 1, cursor: 'pointer', bgcolor: 'transparent' }}
        >
          {faceName === ''
            ? <Box sx={{ width: 72, height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Typography variant={'caption'} color={'text.secondary'}>No face</Typography></Box>
            : <Face url={urlOf(faceName)} index={faceIndex} size={72}/>}
        </Box>
        {faceName === '' ? null : <Button size={'small'} onClick={() => onChange('', 0)}>{clearLabel}</Button>}
      </Box>
      <Collapse in={open} unmountOnExit>
        {sheets === null
          ? (
            <FieldRow>
              <DraftTextField size={'small'} label={'Face sheet'} value={faceName} onText={name => onChange(name, faceIndex)}/>
              <NumberField label={'Face'} value={faceIndex} min={0} max={7} onChange={index => onChange(faceName, index)}/>
            </FieldRow>
          )
          : (
            <FaceGallery
              sheets={sheets}
              faceName={faceName}
              faceIndex={faceIndex}
              urlOf={urlOf}
              onPick={(name, index) =>
              {
                // one click settles both the sheet and the face, so the gallery's work is done.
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

export { Face, FacePicker, matchingSheets };
