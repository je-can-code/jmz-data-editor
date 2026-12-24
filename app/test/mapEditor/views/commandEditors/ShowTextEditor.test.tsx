/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { MapEditorApi } from '../../../../src/mapEditor/core/api/MapEditorApi.ts';
import { CommandCatalog } from '../../../../src/mapEditor/core/commands/CommandCatalog.ts';
import { CommandEditorRegistry } from '../../../../src/mapEditor/core/commands/CommandEditorRegistry.ts';
import { registerBuiltInCommands } from '../../../../src/mapEditor/core/commands/builtin/builtInCommands.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import type { CharacterChoice } from '../../../../src/mapEditor/core/commandList/mapEventChoices.ts';
import { DocumentHub } from '../../../../src/mapEditor/core/history/DocumentHub.ts';
import { eventHistoryKey } from '../../../../src/mapEditor/core/history/historyKeys.ts';
import type { RmmzEventCommand, RmmzMap } from '../../../../src/mapEditor/core/model/rmmzTypes.ts';
import { PluginModuleRegistry } from '../../../../src/mapEditor/core/modules/PluginModuleRegistry.ts';
import { bubblesModule } from '../../../../src/mapEditor/modules/bubbles/bubblesModule.ts';
import type { MapEditorServices } from '../../../../src/mapEditor/services/MapEditorServices.ts';
import { MapEditorServicesProvider } from '../../../../src/mapEditor/services/MapEditorServicesContext.tsx';
import type { HandBuiltEditorEnvironment } from '../../../../src/mapEditor/views/commandEditors/editorEnvironment.tsx';
import { registerHandBuiltEditors } from '../../../../src/mapEditor/views/commandEditors/registerHandBuiltEditors.tsx';
import { TYPING_PAUSE_MS } from '../../../../src/mapEditor/views/commandEditors/TypingBurst.ts';
import { CommandList } from '../../../../src/mapEditor/views/commandList/CommandList.tsx';
import { MapEventsContext, SoundPlayerContext, type SoundPlayer } from '../../../../src/mapEditor/views/commandList/commandListResources.ts';
import type { PluginsJsEntry } from '../../../../src/services/plugins/PluginsJsReader.ts';
import { cmd } from '../../support/commandFixtures.ts';
import { buildMapJson } from '../../support/fixtures.ts';

/*
 * Typing in Show Text lands in the event's history the way typing in its Name box does: one step per burst of typing,
 * never one per key, so one undo takes back what was typed rather than its last letter. A burst ends when the typing
 * pauses, or when the author leaves the box, as clicking anywhere else does; the next key then starts a step of its own.
 * Each case runs the real command list over a real history, with the hand-built editors registered as the app does.
 *
 * While J-Message-Bubbles is on, Show Text offers who the message floats over under the window's place, from the
 * moment the plugin switches on: the player, the event running the message, every actor by name and every event of the
 * map the list is on. A pick lands in the history as one step, written into the text as the code the game reads, which
 * the text box then shows, and words typed before the pick survive it. The preview names who the code floats the
 * message over; without the plugin there is no picker, and the preview words the code itself.
 */
describe('ShowTextEditor', () =>
{
  /**
   * The path to event 1's first page's list.
   */
  const PATH = [ 'events', 1, 'pages', 0, 'list' ] as const;

  /**
   * The event's own history, where every edit to its list lands.
   */
  const HISTORY = eventHistoryKey(1, 1);

  afterEach(() =>
  {
    vi.useRealTimers();
  });

  /**
   * The project's actors, as the editors' pickers are offered them.
   */
  const ACTORS = [ { id: 1, name: 'Jerald' }, { id: 2, name: 'Rupert' } ];

  /**
   * J-Message-Bubbles as Chef Adventure lists it, enabled.
   */
  const BUBBLES_ENABLED: PluginsJsEntry = { name: 'j/message/ext/J-Message-Bubbles', status: true, description: '', parameters: {} };

  /**
   * What a message is opened with: its one line, the window's plugin modules if it has any, and the events of the map
   * its list is on, or null for a list on no map.
   */
  type MessageSetup = {
    readonly line?: string;
    readonly modules?: PluginModuleRegistry;
    readonly events?: readonly CharacterChoice[] | null;
  };

  /**
   * The window's plugin modules with J-Message-Bubbles on.
   * @returns {PluginModuleRegistry} The modules.
   */
  const bubblesOn = (): PluginModuleRegistry =>
  {
    const modules = new PluginModuleRegistry(new CommandCatalog());
    modules.activate([ bubblesModule ], [ BUBBLES_ENABLED ]);
    return modules;
  };

  /**
   * Renders the list holding one message, "Hello" unless given another line, over a real hub, opens the message's
   * editor, and holds the clock.
   * @param {MessageSetup} setup The message's line, the window's modules and the map's events.
   * @returns {Promise<{ hub: DocumentHub, text: HTMLElement }>} The hub and the message's text box.
   */
  const openMessage = async (setup: MessageSetup = {}) =>
  {
    const { line = 'Hello', modules, events = null } = setup;
    const map: RmmzMap = buildMapJson();
    const list: RmmzEventCommand[] = [ cmd(101, 0, [ '', 0, 0, 2, 'Harold' ]), cmd(401, 0, [ line ]), cmd(0, 0) ];
    (map.events[1] as NonNullable<RmmzMap['events'][number]>).pages[0].list = list;
    const hub = new DocumentHub({ clientId: 'window-a' });
    hub.adopt('map:1', map as never);
    const catalog = new CommandCatalog();
    registerBuiltInCommands(catalog);
    const commandEditors = new CommandEditorRegistry();
    const environment: HandBuiltEditorEnvironment = {
      api: null,
      headers: new PluginHeaderStore(),
      names: kind => (kind === 'actor' ? ACTORS : []),
      modules,
    };
    registerHandBuiltEditors(commandEditors, environment);
    const services = {
      hub,
      catalog,
      commandEditors,
      api: { loadDatabaseNames: async () => { throw new Error('no names here'); }, loadCommandUsage: async () => { throw new Error('no counts here'); } } as unknown as MapEditorApi,
      pluginHeaders: new PluginHeaderStore(),
      loadCommandResources: async () => undefined,
      shell: { readClipboard: async () => null },
    } as unknown as MapEditorServices;
    render(
      <MapEditorServicesProvider services={services}>
        <SoundPlayerContext.Provider value={vi.fn<SoundPlayer>()}>
          <MapEventsContext.Provider value={events}>
            <CommandList documentKey={'map:1'} path={PATH} histories={[ HISTORY ]} label={'Page 1'}/>
          </MapEventsContext.Provider>
        </SoundPlayerContext.Provider>
      </MapEditorServicesProvider>
    );
    await act(async () =>
    {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByText(/Hello/));
    vi.useFakeTimers();
    return { hub, text: screen.getByLabelText('Text') };
  };

  /**
   * Types into a box a key at a time, each key arriving well inside the pause of the one before.
   * @param {HTMLElement} box The box.
   * @param {readonly string[]} texts The box's text after each key.
   */
  const typeKeys = (box: HTMLElement, texts: readonly string[]) =>
  {
    texts.forEach(text =>
    {
      fireEvent.change(box, { target: { value: text } });
      act(() => vi.advanceTimersByTime(TYPING_PAUSE_MS / 4));
    });
  };

  /**
   * Reads the message's text as the document holds it.
   * @param {DocumentHub} hub The hub.
   * @returns {string[]} The message's lines.
   */
  const linesOf = (hub: DocumentHub): string[] =>
  {
    const list = hub.document('map:1').valueAt(PATH) as unknown as RmmzEventCommand[];
    return list.filter(command => command.code === 401).map(command => String(command.parameters[0]));
  };

  /**
   * Lists the event's history.
   * @param {DocumentHub} hub The hub.
   * @returns {string[]} The step names.
   */
  const historyOf = (hub: DocumentHub): string[] => hub.history(HISTORY).rows.map(row => row.label);

  it('lands a burst of typing as one step once the typing pauses', async () =>
  {
    // Arrange.
    const { hub, text } = await openMessage();

    // Act: " Hi!" typed a key at a time, then a pause.
    typeKeys(text, [ 'Hello ', 'Hello H', 'Hello Hi', 'Hello Hi!' ]);
    const whileTyping = historyOf(hub);
    act(() => vi.advanceTimersByTime(TYPING_PAUSE_MS));

    // Assert.
    expect([ whileTyping, historyOf(hub), linesOf(hub) ])
      .toStrictEqual([ [], [ 'Edit Show Text' ], [ 'Hello Hi!' ] ]);
  });

  it('takes the whole burst back with one undo, to the text before it', async () =>
  {
    // Arrange.
    const { hub, text } = await openMessage();
    typeKeys(text, [ 'Hello ', 'Hello H', 'Hello Hi', 'Hello Hi!' ]);
    act(() => vi.advanceTimersByTime(TYPING_PAUSE_MS));

    // Act.
    act(() =>
    {
      hub.undo(HISTORY);
    });

    // Assert: the document and the box are both back where they were before the burst.
    expect([ linesOf(hub), (screen.getByLabelText('Text') as HTMLTextAreaElement).value ])
      .toStrictEqual([ [ 'Hello' ], 'Hello' ]);
  });

  it('starts a new step with typing after a pause', async () =>
  {
    // Arrange.
    const { hub, text } = await openMessage();
    typeKeys(text, [ 'Hello ', 'Hello H', 'Hello Hi' ]);
    act(() => vi.advanceTimersByTime(TYPING_PAUSE_MS));

    // Act.
    typeKeys(text, [ 'Hello Hi!' ]);
    act(() => vi.advanceTimersByTime(TYPING_PAUSE_MS));
    act(() =>
    {
      hub.undo(HISTORY);
    });

    // Assert: two steps, and one undo takes back only the second.
    expect([ historyOf(hub).length, linesOf(hub) ])
      .toStrictEqual([ 2, [ 'Hello Hi' ] ]);
  });

  it('ends the burst at once when the author leaves the box, and starts a new step on coming back', async () =>
  {
    // Arrange.
    const { hub, text } = await openMessage();
    typeKeys(text, [ 'Hello ', 'Hello H', 'Hello Hi' ]);

    // Act: leaving the box, as a click elsewhere does, then typing again and leaving again.
    fireEvent.blur(text);
    const onLeaving = [ historyOf(hub).length, linesOf(hub) ];
    typeKeys(text, [ 'Hello Hi!' ]);
    fireEvent.blur(text);

    // Assert.
    expect([ onLeaving, historyOf(hub).length, linesOf(hub) ])
      .toStrictEqual([ [ 1, [ 'Hello Hi' ] ], 2, [ 'Hello Hi!' ] ]);
  });

  it('lands the speaker typed as one step too', async () =>
  {
    // Arrange.
    const { hub } = await openMessage();
    const speaker = screen.getByLabelText('Speaker');

    // Act.
    typeKeys(speaker, [ 'Harold ', 'Harold t', 'Harold th', 'Harold the' ]);
    fireEvent.blur(speaker);

    // Assert.
    expect([ historyOf(hub), (hub.document('map:1').valueAt([ ...PATH, 0, 'parameters', 4 ])) ])
      .toStrictEqual([ [ 'Edit Show Text' ], 'Harold the' ]);
  });

  describe('floating the message over someone', () =>
  {
    /**
     * Reads the text the message preview draws, its chips' words included.
     * @returns {string | null} The preview's text.
     */
    const previewText = (): string | null => screen.getByLabelText('Message preview').textContent;

    /**
     * Opens the picker's list.
     */
    const openPicker = (): void =>
    {
      fireEvent.mouseDown(screen.getByLabelText('Bubble over'));
    };

    it('offers no picker in a window without plugin modules, and the preview words the code itself', async () =>
    {
      // Arrange: nothing beyond a message floating over Jerald.

      // Act.
      await openMessage({ line: '\\pop[a1]Hello' });

      // Assert.
      expect([ screen.queryByLabelText('Bubble over'), previewText() ])
        .toStrictEqual([ null, 'Bubble over a1Hello' ]);
    });

    it('offers the picker as soon as J-Message-Bubbles switches on, showing who the message floats over and naming them in the preview', async () =>
    {
      // Arrange: the window's modules, J-Message-Bubbles not yet on.
      const modules = new PluginModuleRegistry(new CommandCatalog());
      await openMessage({ line: '\\pop[a1]Hello', modules });
      const before = screen.queryByLabelText('Bubble over');

      // Act.
      act(() =>
      {
        modules.activate([ bubblesModule ], [ BUBBLES_ENABLED ]);
      });

      // Assert.
      expect([ before, (screen.getByLabelText('Bubble over') as HTMLInputElement).value, previewText() ])
        .toStrictEqual([ null, 'Jerald', 'Bubble over JeraldHello' ]);
    });

    it('writes who is picked into the message as one step, which the text box then shows', async () =>
    {
      // Arrange.
      const { hub } = await openMessage({ line: '\\pop[a1]Hello', modules: bubblesOn() });
      openPicker();

      // Act.
      fireEvent.click(screen.getByRole('option', { name: 'Rupert' }));

      // Assert.
      expect([ linesOf(hub), historyOf(hub), (screen.getByLabelText('Text') as HTMLTextAreaElement).value ])
        .toStrictEqual([ [ '\\pop[a2]Hello' ], [ 'Edit Show Text' ], '\\pop[a2]Hello' ]);
    });

    it('keeps the words typed before a pick, the box left first as clicking the picker leaves it', async () =>
    {
      // Arrange: " there" typed and not yet handed on, then the box left.
      const { hub, text } = await openMessage({ modules: bubblesOn() });
      typeKeys(text, [ 'Hello ', 'Hello t', 'Hello there' ]);
      fireEvent.blur(text);
      openPicker();

      // Act.
      fireEvent.click(screen.getByRole('option', { name: 'Player' }));

      // Assert: the typing and the pick are a step each, and the words typed sit beside the code.
      expect([ linesOf(hub), historyOf(hub).length, (screen.getByLabelText('Text') as HTMLTextAreaElement).value ])
        .toStrictEqual([ [ '\\pop[player]Hello there' ], 2, '\\pop[player]Hello there' ]);
    });

    it('offers the events of the map the message\'s list is on, after the actors', async () =>
    {
      // Arrange.
      await openMessage({ modules: bubblesOn(), events: [ { id: 3, label: '003 (02,00) - Gate Guard' } ] });

      // Act.
      openPicker();

      // Assert.
      expect(screen.getAllByRole('option').map(option => option.textContent))
        .toStrictEqual([ 'No bubble', 'Player', 'This Event', 'Jerald', 'Rupert', '003 (02,00) - Gate Guard' ]);
    });
  });
});
