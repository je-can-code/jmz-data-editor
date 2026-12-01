import { AUDIO_FOLDERS, IMAGE_FOLDERS, type AudioFolder, type ImageFolder } from '../api/MapEditorApi.ts';

/**
 * Where a file picker's files live: a folder of sounds under audio/, or of pictures under img/.
 */
type FileSource =
  | { readonly kind: 'audio'; readonly folder: AudioFolder }
  | { readonly kind: 'image'; readonly folder: ImageFolder };

/**
 * The name a field holds when it names no file at all, as RMMZ writes it.
 */
const NO_FILE = '';

/**
 * Reports whether a folder is one of the audio folders, which the server lists and plays sounds from.
 * @param {string} folder The folder's name.
 * @returns {boolean} True when it is.
 */
const isAudioFolder = (folder: string): folder is AudioFolder =>
{
  return (AUDIO_FOLDERS as readonly string[]).includes(folder);
};

/**
 * Reports whether a folder is one of the image folders, which the server lists and serves pictures from.
 * @param {string} folder The folder's name.
 * @returns {boolean} True when it is.
 */
const isImageFolder = (folder: string): folder is ImageFolder =>
{
  return (IMAGE_FOLDERS as readonly string[]).includes(folder);
};

/**
 * Finds where a field's files come from, when its folder is one the server can list. Anything else, such as the
 * movies a Play Movie command names, has no picker and is typed by name.
 * @param {'audio' | 'image'} kind Whether the field names a sound or a picture.
 * @param {string | undefined} folder The field's folder, if it names one.
 * @returns {FileSource | null} The source, or null when no picker can list the folder.
 */
const fileSourceOf = (kind: 'audio' | 'image', folder: string | undefined): FileSource | null =>
{
  // a field that names no folder has nowhere to list from.
  if (folder === undefined)
  {
    return null;
  }

  // a sound is listed from an audio folder, and only from one.
  if (kind === 'audio')
  {
    return isAudioFolder(folder)
      ? { kind, folder }
      : null;
  }

  // a picture is listed from an image folder, and only from one.
  return isImageFolder(folder)
    ? { kind, folder }
    : null;
};

/**
 * Reads the folder a plugin's header names for a file argument (`@dir img/faces/`) as a source a picker can list: a
 * folder under img/ or audio/ that the server serves, with or without the trailing slash RMMZ writes. A header that
 * names no folder, or one no picker lists, gets no source, and its argument is typed.
 * @param {string | undefined} dir The header's folder, if it names one.
 * @returns {FileSource | null} The source, or null when no picker can list the folder.
 */
const fileSourceOfDir = (dir: string | undefined): FileSource | null =>
{
  // a header that names no folder has nowhere to list from.
  if (dir === undefined)
  {
    return null;
  }

  // only a folder directly under img/ or audio/ is one the server lists.
  const match = /^(img|audio)\/([a-z0-9_]+)\/?$/u.exec(dir.trim());
  if (match === null)
  {
    return null;
  }

  const [ , root, folder ] = match;
  const kind = root === 'img'
    ? 'image'
    : 'audio';
  return fileSourceOf(kind, folder);
};

/**
 * Names the folder a source's files sit in, as the project keeps it, for saying where a file comes from.
 * @param {FileSource} source The source.
 * @returns {string} Such as "audio/bgm" or "img/parallaxes".
 */
const folderPath = (source: FileSource): string =>
{
  const root = source.kind === 'audio'
    ? 'audio'
    : 'img';
  return `${root}/${source.folder}`;
};

/**
 * Reports whether a field names a file its folder does not hold, such as a typo or a file removed since: the game
 * cannot load it. Naming no file is never missing anything.
 * @param {readonly string[]} files The folder's files, by name without their extension.
 * @param {string} name The name the field holds.
 * @returns {boolean} True when the folder lacks it.
 */
const isMissingFile = (files: readonly string[], name: string): boolean =>
{
  return name !== NO_FILE && files.includes(name) === false;
};

/**
 * What a file picker offers, in order: no file, then a file the field names that the folder lacks, so that showing the
 * picker never changes the field, then the folder's files in the order they were listed.
 * @param {readonly string[]} files The folder's files, by name without their extension.
 * @param {string} current The name the field holds now.
 * @returns {string[]} The choices; the empty name stands for no file.
 */
const fileChoices = (files: readonly string[], current: string): string[] =>
{
  // a name the folder lacks stays on offer, right after no file, rather than quietly disappearing.
  const kept = isMissingFile(files, current)
    ? [ current ]
    : [];
  return [ NO_FILE, ...kept, ...files ];
};

export { fileChoices, fileSourceOf, fileSourceOfDir, folderPath, isAudioFolder, isImageFolder, isMissingFile, NO_FILE };
export type { FileSource };
