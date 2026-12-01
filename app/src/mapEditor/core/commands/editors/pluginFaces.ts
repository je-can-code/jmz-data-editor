import { fileSourceOfDir, NO_FILE } from '../../files/fileChoices.ts';
import type { PluginArgSchema } from '../pluginHeaders/pluginHeader.ts';
import { setPluginArg, type PluginCommandModel } from './pluginCommand.ts';

/**
 * A face a plugin command picks with two arguments: the face sheet's file, and the index of the face on that sheet.
 */
type PluginFacePair = {
  /**
   * The file argument naming the sheet, from img/faces.
   */
  readonly sheet: PluginArgSchema;

  /**
   * The number argument naming the face on it.
   */
  readonly index: PluginArgSchema;
};

/**
 * Reports whether an argument names a face sheet: a file its header says comes from img/faces.
 * @param {PluginArgSchema} arg The argument.
 * @returns {boolean} True when it does.
 */
const isFaceSheet = (arg: PluginArgSchema): boolean =>
{
  // only img/ holds a folder named faces, so the folder's name alone says it is the face sheets.
  const source = fileSourceOfDir(arg.dir);
  return arg.type === 'file'
    && source !== null
    && source.folder === 'faces';
};

/**
 * Reports whether an argument is a face's index: a number named as an index, such as "faceIndex".
 * @param {PluginArgSchema | undefined} arg The argument, if there is one.
 * @returns {boolean} True when it is.
 */
const isFaceIndex = (arg: PluginArgSchema | undefined): arg is PluginArgSchema =>
{
  return arg !== undefined
    && arg.type === 'number'
    && /index$/iu.test(arg.name);
};

/**
 * Finds the faces among a command's arguments: a face sheet followed directly by its index, which together pick one
 * face and are picked together, the way Show Text picks its face. An index must sit right after its sheet and be
 * named as one, so an unrelated number after a sheet is never mistaken for it.
 * @param {readonly PluginArgSchema[]} args The command's arguments, in the header's order.
 * @returns {Map<string, PluginFacePair>} Each pair, by the name of its sheet's argument.
 */
const facePairsOf = (args: readonly PluginArgSchema[]): Map<string, PluginFacePair> =>
{
  const pairs = new Map<string, PluginFacePair>();
  args.forEach((arg, position) =>
  {
    // a sheet pairs only with the index directly after it.
    const next = args[position + 1];
    if (isFaceSheet(arg) && isFaceIndex(next))
    {
      pairs.set(arg.name, { sheet: arg, index: next });
    }
  });

  return pairs;
};

/**
 * The index a pair stores when it picks no face: the index argument's own default, which is how its plugin says "no
 * face" (J-Log's is -1), or 0 when its default is no number.
 * @param {PluginFacePair} pair The pair.
 * @returns {string} The index, as the text a plugin argument stores.
 */
const noFaceIndex = (pair: PluginFacePair): string =>
{
  const fallback = Number.parseInt(pair.index.default ?? '', 10);
  return Number.isInteger(fallback)
    ? String(fallback)
    : '0';
};

/**
 * Sets the face a pair picks, both arguments in one change: the sheet and the face on it, or no face, which puts the
 * index back to its plugin's own value for none.
 * @param {PluginCommandModel} model The command.
 * @param {PluginFacePair} pair The pair.
 * @param {string} faceName The sheet picked; empty for no face.
 * @param {number} faceIndex The face on it.
 * @returns {PluginCommandModel} The command with the face set.
 */
const setPluginFace = (model: PluginCommandModel, pair: PluginFacePair, faceName: string, faceIndex: number): PluginCommandModel =>
{
  const index = faceName === NO_FILE
    ? noFaceIndex(pair)
    : String(faceIndex);
  const named = setPluginArg(model, pair.sheet.name, faceName);
  return setPluginArg(named, pair.index.name, index);
};

/**
 * Reads the face a pair picks now, for the face picker to draw: an index it cannot draw (none, or off the sheet's
 * eight faces) shows as the first face, and is only written over when another face is picked.
 * @param {PluginCommandModel} model The command.
 * @param {PluginFacePair} pair The pair.
 * @returns {{ faceName: string, faceIndex: number }} The sheet, and the face on it.
 */
const faceOf = (model: PluginCommandModel, pair: PluginFacePair): { faceName: string; faceIndex: number } =>
{
  const faceName = String(model.args[pair.sheet.name] ?? NO_FILE);
  const index = Number.parseInt(String(model.args[pair.index.name] ?? ''), 10);
  const onSheet = Number.isInteger(index) && index >= 0 && index <= 7;
  return { faceName, faceIndex: onSheet ? index : 0 };
};

export { faceOf, facePairsOf, setPluginFace };
export type { PluginFacePair };
