import { describe, expect, it } from 'vitest';
import type { PluginCommandModel } from '../../../../../src/mapEditor/core/commands/editors/pluginCommand.ts';
import { faceOf, facePairsOf, setPluginFace } from '../../../../../src/mapEditor/core/commands/editors/pluginFaces.ts';
import type { PluginArgSchema } from '../../../../../src/mapEditor/core/commands/pluginHeaders/pluginHeader.ts';

/*
 * A plugin command can pick a face with two arguments, the sheet from img/faces and the index of the face on it, and
 * the editor picks them together the way Show Text does. So a pair is only ever a face sheet followed directly by a
 * number named as an index: a sheet from any other folder, a number that is no index, or an index somewhere else is
 * left alone as its own argument. Picking writes both in one change, as the text plugin arguments keep; picking no
 * face puts the index back to the plugin's own value for none (J-Log's -1), and reading a face the picker cannot draw
 * shows the first face without writing anything.
 */
describe('pluginFaces', () =>
{
  /**
   * J-Log's Add DiaLog: a message, a face sheet from img/faces, and its index, where -1 is no face.
   */
  const ADD_DIALOG: readonly PluginArgSchema[] = [
    { name: 'lines', type: 'multiline_string' },
    { name: 'faceName', type: 'file', dir: 'img/faces/' },
    { name: 'faceIndex', type: 'number', min: -1, max: 7, default: '-1' },
  ];

  /**
   * An Add DiaLog command showing face 5 of face_je.
   * @returns {PluginCommandModel} The command.
   */
  const dialog = (): PluginCommandModel => ({
    plugin: 'j/log/J-Log',
    command: 'addDiaLog',
    text: 'Add DiaLog',
    args: { lines: 'Hello', faceName: 'face_je', faceIndex: '4' },
  });

  describe('facePairsOf', () =>
  {
    it('pairs a face sheet with the index right after it', () =>
    {
      // Arrange.

      // Act.
      const pairs = facePairsOf(ADD_DIALOG);

      // Assert.
      expect([ ...pairs ].map(([ name, pair ]) => [ name, pair.sheet.name, pair.index.name ]))
        .toStrictEqual([ [ 'faceName', 'faceName', 'faceIndex' ] ]);
    });

    it('pairs nothing for a sheet from another folder, a face typed as text, a number that is no index, an index kept as text, or a sheet with nothing after it', () =>
    {
      // Arrange: a picture with an index, a face named as text with an index, a face with a size, a face with its index
      // as text, and a face last of all.
      const args: PluginArgSchema[] = [
        { name: 'picture', type: 'file', dir: 'img/pictures/' },
        { name: 'pictureIndex', type: 'number' },
        { name: 'faceText', type: 'string', dir: 'img/faces/' },
        { name: 'faceTextIndex', type: 'number' },
        { name: 'face', type: 'file', dir: 'img/faces' },
        { name: 'size', type: 'number' },
        { name: 'portrait', type: 'file', dir: 'img/faces/' },
        { name: 'portraitIndex', type: 'string' },
        { name: 'lastFace', type: 'file', dir: 'img/faces/' },
      ];

      // Act.
      const pairs = facePairsOf(args);

      // Assert.
      expect(pairs.size)
        .toBe(0);
    });
  });

  describe('setPluginFace', () =>
  {
    it('picks the sheet and the face on it in one change, as text', () =>
    {
      // Arrange.
      const pair = facePairsOf(ADD_DIALOG).get('faceName')!;

      // Act.
      const next = setPluginFace(dialog(), pair, 'face_rp', 6);

      // Assert: the message is untouched.
      expect(next.args)
        .toStrictEqual({ lines: 'Hello', faceName: 'face_rp', faceIndex: '6' });
    });

    it('puts the index back to its plugin\'s value for none when no face is picked', () =>
    {
      // Arrange.
      const pair = facePairsOf(ADD_DIALOG).get('faceName')!;

      // Act.
      const next = setPluginFace(dialog(), pair, '', 0);

      // Assert.
      expect(next.args)
        .toStrictEqual({ lines: 'Hello', faceName: '', faceIndex: '-1' });
    });

    it('puts the index at 0 for no face when its plugin gives no number for none', () =>
    {
      // Arrange: an index with no default.
      const pair = facePairsOf([ ADD_DIALOG[1], { name: 'faceIndex', type: 'number' } ]).get('faceName')!;

      // Act.
      const next = setPluginFace(dialog(), pair, '', 3);

      // Assert.
      expect(next.args)
        .toStrictEqual({ lines: 'Hello', faceName: '', faceIndex: '0' });
    });
  });

  describe('faceOf', () =>
  {
    it('reads the sheet and the face on it', () =>
    {
      // Arrange.
      const pair = facePairsOf(ADD_DIALOG).get('faceName')!;

      // Act.
      const face = faceOf(dialog(), pair);

      // Assert.
      expect(face)
        .toStrictEqual({ faceName: 'face_je', faceIndex: 4 });
    });

    it('shows the first face for an index the sheet does not hold, or none at all', () =>
    {
      // Arrange: no face (-1), one past the sheet's eight, and an index never written.
      const pair = facePairsOf(ADD_DIALOG).get('faceName')!;
      const models: PluginCommandModel[] = [ '-1', '8' ].map(faceIndex => ({ ...dialog(), args: { faceName: 'face_je', faceIndex } }));
      models.push({ ...dialog(), args: {} });

      // Act.
      const faces = models.map(model => faceOf(model, pair));

      // Assert.
      expect(faces)
        .toStrictEqual([ { faceName: 'face_je', faceIndex: 0 }, { faceName: 'face_je', faceIndex: 0 }, { faceName: '', faceIndex: 0 } ]);
    });
  });
});
