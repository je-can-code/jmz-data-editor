import { describe, expect, it } from 'vitest';
import {
  fileChoices,
  fileSourceOf,
  fileSourceOfDir,
  folderPath,
  isAudioFolder,
  isImageFolder,
  isMissingFile,
  NO_FILE,
} from '../../../../src/mapEditor/core/files/fileChoices.ts';

/*
 * A file picker offers what a folder holds, and owes the field it edits one promise above all: showing the picker
 * never changes the field. So a name the folder lacks (a typo, a file removed since) stays on offer, flagged as
 * missing, instead of quietly vanishing from the list; no file at all is always the first choice; and a name is judged
 * by exact spelling, since the game loads files by exact name. Only folders the server can list get a picker at all;
 * anything else, such as a movie, is typed.
 */
describe('fileChoices', () =>
{
  describe('isAudioFolder', () =>
  {
    it('knows the four audio folders, and no image folder or anything else', () =>
    {
      // Arrange.
      const folders = [ 'bgm', 'bgs', 'me', 'se', 'pictures', 'movies', 'audio/se' ];

      // Act.
      const answers = folders.map(isAudioFolder);

      // Assert.
      expect(answers)
        .toStrictEqual([ true, true, true, true, false, false, false ]);
    });
  });

  describe('isImageFolder', () =>
  {
    it('knows the image folders, and no audio folder, movies or a path', () =>
    {
      // Arrange.
      const folders = [ 'parallaxes', 'battlebacks1', 'battlebacks2', 'pictures', 'faces', 'se', 'movies', 'img/pictures' ];

      // Act.
      const answers = folders.map(isImageFolder);

      // Assert.
      expect(answers)
        .toStrictEqual([ true, true, true, true, true, false, false, false ]);
    });
  });

  describe('fileSourceOf', () =>
  {
    it('finds a sound in its audio folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOf('audio', 'bgm');

      // Assert.
      expect(source)
        .toStrictEqual({ kind: 'audio', folder: 'bgm' });
    });

    it('finds no sound in an image folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOf('audio', 'pictures');

      // Assert.
      expect(source)
        .toBeNull();
    });

    it('finds a picture in its image folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOf('image', 'parallaxes');

      // Assert.
      expect(source)
        .toStrictEqual({ kind: 'image', folder: 'parallaxes' });
    });

    it('finds no picture among the movies or the sounds', () =>
    {
      // Arrange.
      const folders = [ 'movies', 'se' ];

      // Act.
      const sources = folders.map(folder => fileSourceOf('image', folder));

      // Assert.
      expect(sources)
        .toStrictEqual([ null, null ]);
    });

    it('finds nothing for a field that names no folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOf('image', undefined);

      // Assert.
      expect(source)
        .toBeNull();
    });
  });

  describe('fileSourceOfDir', () =>
  {
    it('reads a plugin header\'s image folder, with or without its trailing slash', () =>
    {
      // Arrange.
      const dirs = [ 'img/faces/', 'img/faces' ];

      // Act.
      const sources = dirs.map(fileSourceOfDir);

      // Assert.
      expect(sources)
        .toStrictEqual([ { kind: 'image', folder: 'faces' }, { kind: 'image', folder: 'faces' } ]);
    });

    it('reads a plugin header\'s audio folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOfDir('audio/se/');

      // Assert.
      expect(source)
        .toStrictEqual({ kind: 'audio', folder: 'se' });
    });

    it('finds nothing for a folder outside img/ and audio/, or one deeper down', () =>
    {
      // Arrange.
      const dirs = [ 'movies/', 'img/faces/extra/', 'data/' ];

      // Act.
      const sources = dirs.map(fileSourceOfDir);

      // Assert.
      expect(sources)
        .toStrictEqual([ null, null, null ]);
    });

    it('finds nothing for an img/ folder the server does not serve', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOfDir('img/unknown/');

      // Assert.
      expect(source)
        .toBeNull();
    });

    it('finds nothing for a header that names no folder', () =>
    {
      // Arrange.

      // Act.
      const source = fileSourceOfDir(undefined);

      // Assert.
      expect(source)
        .toBeNull();
    });
  });

  describe('folderPath', () =>
  {
    it('says where sounds and pictures sit, under audio/ and img/', () =>
    {
      // Arrange.

      // Act.
      const paths = [ folderPath({ kind: 'audio', folder: 'bgs' }), folderPath({ kind: 'image', folder: 'battlebacks2' }) ];

      // Assert.
      expect(paths)
        .toStrictEqual([ 'audio/bgs', 'img/battlebacks2' ]);
    });
  });

  describe('isMissingFile', () =>
  {
    it('flags a name the folder lacks, by exact spelling', () =>
    {
      // Arrange: the folder holds Battle1, which the lowercase name must not pass for.
      const files = [ 'Battle1', 'Field1' ];

      // Act.
      const answers = [ isMissingFile(files, 'battle1'), isMissingFile(files, 'Dungeon1') ];

      // Assert.
      expect(answers)
        .toStrictEqual([ true, true ]);
    });

    it('passes a name the folder holds', () =>
    {
      // Arrange.
      const files = [ 'Battle1', 'Field1' ];

      // Act.
      const missing = isMissingFile(files, 'Field1');

      // Assert.
      expect(missing)
        .toBe(false);
    });

    it('never flags naming no file, even in an empty folder', () =>
    {
      // Arrange.

      // Act.
      const missing = isMissingFile([], NO_FILE);

      // Assert.
      expect(missing)
        .toBe(false);
    });
  });

  describe('fileChoices', () =>
  {
    it('offers no file first, then the folder in its listed order', () =>
    {
      // Arrange.
      const files = [ 'Battle1', 'Field1', 'Town1' ];

      // Act.
      const choices = fileChoices(files, 'Field1');

      // Assert: the named file is offered once, where the folder lists it.
      expect(choices)
        .toStrictEqual([ NO_FILE, 'Battle1', 'Field1', 'Town1' ]);
    });

    it('keeps a name the folder lacks on offer, right after no file', () =>
    {
      // Arrange.
      const files = [ 'Battle1', 'Field1' ];

      // Act.
      const choices = fileChoices(files, 'Theme9');

      // Assert.
      expect(choices)
        .toStrictEqual([ NO_FILE, 'Theme9', 'Battle1', 'Field1' ]);
    });

    it('offers no file once, when the field names none', () =>
    {
      // Arrange.
      const files = [ 'Battle1' ];

      // Act.
      const choices = fileChoices(files, NO_FILE);

      // Assert.
      expect(choices)
        .toStrictEqual([ NO_FILE, 'Battle1' ]);
    });
  });
});
