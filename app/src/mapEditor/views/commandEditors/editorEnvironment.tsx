import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { MapEditorApi } from '../../core/api/MapEditorApi.ts';
import type { CommandFieldKind } from '../../core/commands/catalogTypes.ts';
import { PluginHeaderStore, type PluginHeaderLibrary } from '../../core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import type { LocationPicker } from '../../core/locations/LocationPicks.ts';
import type { RmmzMapInfo } from '../../core/model/rmmzTypes.ts';
import type { MessageSetting } from '../../core/modules/PluginModule.ts';
import type { PluginModuleRegistry } from '../../core/modules/PluginModuleRegistry.ts';

/**
 * One row a picker offers: a database row's id and name.
 */
type NamedOption = {
  readonly id: number;
  readonly name: string;
};

/**
 * Lists the rows of a kind of database id (switches, variables, actors, items and the rest), for pickers. Without
 * one, ids are typed as numbers.
 */
type DatabaseNames = (kind: CommandFieldKind) => readonly NamedOption[];

/**
 * What Show Text reads of the window's plugin modules: the settings they add to it, and word of them switching on and
 * off, which changes those settings.
 */
type MessageSettingSource = Pick<PluginModuleRegistry, 'subscribe' | 'revision' | 'messageSettings'>;

/**
 * What the hand-built editors run on besides the command they edit: the server (faces, maps and plugin sources
 * come through it), the plugin headers, the database names pickers offer, and the plugin modules.
 */
type HandBuiltEditorEnvironment = {
  /**
   * The server, or null when none is configured.
   */
  readonly api: MapEditorApi | null;

  /**
   * The plugin headers, which arrive after the editors may already be open.
   */
  readonly headers: PluginHeaderStore;

  /**
   * Database names for pickers; ids are typed as numbers without them.
   */
  readonly names?: DatabaseNames;

  /**
   * Picks a transfer's landing spot on a map; the transfer editor offers it only when present, which it is in every
   * window with a project server to read maps from.
   */
  readonly pickLocation?: LocationPicker;

  /**
   * The window's plugin modules, whose settings Show Text offers under its own, as J-Message-Bubbles adds who the message
   * floats over; without them, Show Text offers its own settings alone.
   */
  readonly modules?: MessageSettingSource;
};

/**
 * An environment with no server, no headers and no names: every editor still opens, with plain inputs.
 */
const EMPTY_ENVIRONMENT: HandBuiltEditorEnvironment = { api: null, headers: new PluginHeaderStore() };

/**
 * The plugin modules of an environment without any: they add no settings, and never switch on.
 */
const NO_MODULES: MessageSettingSource = {
  subscribe: () => () => undefined,
  revision: 0,
  messageSettings: () => [],
};

/**
 * Carries the environment to the editors the registration bound it to.
 */
const EditorEnvironmentContext = createContext<HandBuiltEditorEnvironment>(EMPTY_ENVIRONMENT);

/**
 * Provides the environment to the editors below it.
 * @param {{ environment: HandBuiltEditorEnvironment, children: React.ReactNode }} props The environment and the tree below it.
 * @returns {React.JSX.Element} The provider.
 */
const EditorEnvironmentProvider = (props: { environment: HandBuiltEditorEnvironment; children: React.ReactNode }) =>
{
  const { environment, children } = props;
  return (
    <EditorEnvironmentContext.Provider value={environment}>
      {children}
    </EditorEnvironmentContext.Provider>
  );
};

/**
 * Reads the environment.
 * @returns {HandBuiltEditorEnvironment} The environment.
 */
const useEditorEnvironment = (): HandBuiltEditorEnvironment =>
{
  return useContext(EditorEnvironmentContext);
};

/**
 * Reads the plugin headers, and re-renders when they arrive.
 * @returns {PluginHeaderLibrary} The headers read so far.
 */
const usePluginHeaders = (): PluginHeaderLibrary =>
{
  const { headers } = useEditorEnvironment();
  return useSyncExternalStore(
    listener => headers.subscribe(listener),
    () => headers.library(),
  );
};

/**
 * Lists a kind of database row for a picker.
 * @param {CommandFieldKind} kind The kind of id.
 * @returns {readonly NamedOption[]} The rows; empty without database names.
 */
const useDatabaseOptions = (kind: CommandFieldKind): readonly NamedOption[] =>
{
  const { names } = useEditorEnvironment();
  return names === undefined
    ? []
    : names(kind);
};

/**
 * Lists the settings the plugin modules add to Show Text, and re-renders as modules switch on and off, so a plugin
 * enabled while a message is open offers its setting there at once.
 * @returns {readonly MessageSetting[]} The settings, in the order the modules added them; empty without modules.
 */
const useMessageSettings = (): readonly MessageSetting[] =>
{
  const { modules = NO_MODULES } = useEditorEnvironment();
  useSyncExternalStore(modules.subscribe, () => modules.revision);
  return modules.messageSettings();
};

/**
 * Settles a load into state, unless the component has moved on by the time it lands. A failed load leaves the
 * state as it was, which every caller reads as "not available".
 * @param {Promise<T> | undefined} pending The load, or undefined when there is none.
 * @param {(value: T) => void} settle Stores what loaded.
 * @returns {() => void} Stops listening for it.
 */
const settleWhileCurrent = <T,>(pending: Promise<T> | undefined, settle: (value: T) => void): (() => void) =>
{
  let current = true;
  pending?.then(value =>
  {
    if (current)
    {
      settle(value);
    }
  }).catch(() => undefined);

  return () =>
  {
    current = false;
  };
};

/**
 * Lists the face sheets in {@code img/faces}.
 * @returns {readonly string[] | null} The sheets, or null until listed or when the server cannot list folders.
 */
const useFaceNames = (): readonly string[] | null =>
{
  const { api } = useEditorEnvironment();
  const [ faces, setFaces ] = useState<readonly string[] | null>(null);
  useEffect(() => settleWhileCurrent(api?.listImages?.('faces'), setFaces), [ api ]);
  return faces;
};

/**
 * Reads the map tree, for map pickers.
 * @returns {readonly (RmmzMapInfo | null)[] | null} The rows, or null until read.
 */
const useMapInfos = (): readonly (RmmzMapInfo | null)[] | null =>
{
  const { api } = useEditorEnvironment();
  const [ infos, setInfos ] = useState<readonly (RmmzMapInfo | null)[] | null>(null);
  useEffect(() => settleWhileCurrent(api?.loadMapInfos(), setInfos), [ api ]);
  return infos;
};

export {
  EditorEnvironmentProvider,
  EMPTY_ENVIRONMENT,
  settleWhileCurrent,
  useDatabaseOptions,
  useEditorEnvironment,
  useFaceNames,
  useMapInfos,
  useMessageSettings,
  usePluginHeaders,
};
export type { DatabaseNames, HandBuiltEditorEnvironment, MessageSettingSource, NamedOption };
