import React, { useEffect, useState } from 'react';
import { Autocomplete, Box, createFilterOptions, TextField } from '@mui/material';
import type { ImageFolder, MapEditorApi } from '../../core/api/MapEditorApi.ts';
import { fileChoices, folderPath, isMissingFile, NO_FILE, type FileSource } from '../../core/files/fileChoices.ts';
import { CommitTextField } from '../commandList/CommitTextField.tsx';

/**
 * What a file picker takes.
 */
type FilePickerProps = {
  /**
   * What the field is called.
   */
  readonly label: string;

  /**
   * The file the field names now, without its extension; empty for none.
   */
  readonly value: string;

  /**
   * Where its files come from.
   */
  readonly source: FileSource;

  /**
   * The server the files are listed from, or null in a window without one.
   */
  readonly api: MapEditorApi | null;

  /**
   * Takes the file picked, or typed where the folder cannot be listed; empty for none.
   */
  readonly onChange: (name: string) => void;

  /**
   * A line beneath the picker, shown while the file it names is in its folder.
   */
  readonly helperText?: string;
};

/**
 * Where a folder's listing stands: still being asked for, listed, or failed.
 */
type FolderListing =
  | { readonly state: 'asking' }
  | { readonly state: 'listed'; readonly files: readonly string[] }
  | { readonly state: 'failed' };

/**
 * A listing still being asked for.
 */
const ASKING: FolderListing = { state: 'asking' };

/**
 * A listing the server could not give.
 */
const FAILED: FolderListing = { state: 'failed' };

/**
 * How a choice reads in the list and in the field: its name, or "None" for no file.
 * @param {string} name The choice.
 * @returns {string} What it reads as.
 */
const fileLabel = (name: string): string =>
{
  return name === NO_FILE
    ? 'None'
    : name;
};

/**
 * Keeps the list short while typing, however large the folder: img/characters can hold well over a thousand sheets.
 */
const filterFiles = createFilterOptions<string>({ limit: 200, stringify: fileLabel });

/**
 * Reports whether a server can list a source's folder at all; a server without listings is still a server, and its
 * fields are typed by name.
 * @param {MapEditorApi} api The server.
 * @param {FileSource} source Where the files are.
 * @returns {boolean} True when it can.
 */
const canListFiles = (api: MapEditorApi, source: FileSource): boolean =>
{
  return source.kind === 'audio'
    ? api.listAudio !== undefined
    : api.listImages !== undefined;
};

/**
 * Lists a source's files, and lists them again whenever asked, as the picker does each time it opens, so a file
 * added while the editor is open is offered without a restart. Only the folder's name and kind are watched, so a
 * caller can hand over a fresh source object on every draw without the folder being listed every time. A listing
 * is held with the folder it came from, so a picker moved onto another folder never judges a name against the old one.
 * @param {MapEditorApi | null} api The server.
 * @param {FileSource} source Where the files are.
 * @returns {{ listing: FolderListing, relist: () => void }} The listing so far, and a way to ask for it again.
 */
const useFolderListing = (api: MapEditorApi | null, source: FileSource) =>
{
  const path = folderPath(source);
  const [ held, setHeld ] = useState<{ path: string; listing: FolderListing }>({ path, listing: ASKING });
  const [ asks, setAsks ] = useState(0);

  useEffect(() =>
  {
    // sounds are listed from their audio folder and pictures from their image folder; a window without a server, or
    // with one that cannot list, has nothing to wait for.
    const pending = source.kind === 'audio'
      ? api?.listAudio?.(source.folder)
      : api?.listImages?.(source.folder);
    if (pending === undefined)
    {
      return undefined;
    }

    // a listing that lands after the picker has moved on is dropped; a failed one falls back to typing the name.
    let current = true;
    pending.then(
      files =>
      {
        if (current)
        {
          setHeld({ path, listing: { state: 'listed', files } });
        }
      },
      () =>
      {
        if (current)
        {
          setHeld({ path, listing: FAILED });
        }
      },
    );

    return () =>
    {
      current = false;
    };
  }, [ api, source.kind, source.folder, path, asks ]);

  // a listing held for another folder counts as none yet.
  const listing = held.path === path
    ? held.listing
    : ASKING;
  return { listing, relist: () => setAsks(count => count + 1) };
};

/**
 * The files to judge a name against: the folder's, once listed. Until then the folder is taken to hold the field's
 * own file, so nothing is flagged as missing before the listing says so.
 * @param {FolderListing} listing The listing so far.
 * @param {string} value The name the field holds.
 * @returns {readonly string[]} The files.
 */
const knownFiles = (listing: FolderListing, value: string): readonly string[] =>
{
  if (listing.state === 'listed')
  {
    return listing.files;
  }

  return value === NO_FILE
    ? []
    : [ value ];
};

/**
 * Shows a chosen picture small, beneath its picker, so a picture can be told apart from its name. No file, or a
 * picture that will not load, shows nothing.
 * @param {{ api: MapEditorApi, folder: ImageFolder, name: string }} props The server, the picture's folder and its name.
 * @returns {React.JSX.Element | null} The picture, or nothing.
 */
const ImagePreview = (props: { api: MapEditorApi; folder: ImageFolder; name: string }) =>
{
  const { api, folder, name } = props;
  const [ broken, setBroken ] = useState<string | null>(null);
  if (name === NO_FILE)
  {
    return null;
  }

  // a picture that failed to load stays hidden until the field names another.
  const url = api.imageUrl(folder, name);
  if (broken === url)
  {
    return null;
  }

  return (
    <Box
      component={'img'}
      src={url}
      alt={name}
      onError={() => setBroken(url)}
      sx={{ display: 'block', mt: 1, maxWidth: '100%', maxHeight: 96, objectFit: 'contain' }}
    />
  );
};

/**
 * Picks a file from its folder by name, narrowing the list as the author types, with no file at the top of it. A name
 * the folder lacks still shows, flagged, so showing the picker never changes the field. Where the folder cannot be
 * listed, the name is typed instead. A chosen picture shows beneath its picker.
 * @param {FilePickerProps} props The picker's props.
 * @returns {React.JSX.Element} The picker.
 */
const FilePicker = (props: FilePickerProps) =>
{
  const { label, value, source, api, onChange, helperText } = props;
  const { listing, relist } = useFolderListing(api, source);
  const where = folderPath(source);

  // with nothing to pick from (no server, a server that cannot list the folder, or a listing that failed), the name is
  // typed, as it always could be.
  if (api === null || canListFiles(api, source) === false || listing.state === 'failed')
  {
    return (
      <CommitTextField
        label={label}
        helperText={helperText ?? `From ${where}`}
        size={'small'}
        fullWidth
        value={value}
        onCommit={onChange}
      />
    );
  }

  const files = knownFiles(listing, value);
  const missing = isMissingFile(files, value);
  return (
    <Box sx={{ flexGrow: 1, minWidth: 160 }}>
      <Autocomplete
        size={'small'}
        fullWidth
        options={fileChoices(files, value)}
        value={value}
        loading={listing.state === 'asking'}
        filterOptions={filterFiles}
        getOptionLabel={fileLabel}
        disableClearable={value === NO_FILE}
        onOpen={relist}
        onChange={(_event, picked) =>
        {
          // clearing the field picks no file. Picking the file already named never lands here: the picker only reports
          // a change.
          onChange(picked ?? NO_FILE);
        }}
        renderInput={params => (
          <TextField
            {...params}
            label={label}
            error={missing}
            helperText={missing ? `Missing from ${where}` : helperText}
          />
        )}
      />
      {source.kind === 'image' && missing === false && <ImagePreview api={api} folder={source.folder} name={value}/>}
    </Box>
  );
};

export { FilePicker };
export type { FilePickerProps };
