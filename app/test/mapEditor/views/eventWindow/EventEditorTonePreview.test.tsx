/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { WindowShell } from '../../../../src/core/infrastructure/shell/WindowShell.ts';
import { CommandCatalog } from '../../../../src/mapEditor/core/commands/CommandCatalog.ts';
import { CommandEditorRegistry } from '../../../../src/mapEditor/core/commands/CommandEditorRegistry.ts';
import { registerBuiltInCommands } from '../../../../src/mapEditor/core/commands/builtin/builtInCommands.ts';
import { PluginHeaderStore } from '../../../../src/mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import { DocumentHub } from '../../../../src/mapEditor/core/history/DocumentHub.ts';
import { mapHistoryKey } from '../../../../src/mapEditor/core/history/historyKeys.ts';
import { mapDocumentKey } from '../../../../src/mapEditor/core/model/documentKeys.ts';
import type { JsonValue } from '../../../../src/mapEditor/core/model/json.ts';
import { PluginModuleRegistry } from '../../../../src/mapEditor/core/modules/PluginModuleRegistry.ts';
import type { MapEditorServices } from '../../../../src/mapEditor/services/MapEditorServices.ts';
import { MapEditorServicesProvider } from '../../../../src/mapEditor/services/MapEditorServicesContext.tsx';
import { SoundPlayerContext, type TonePreviewMap } from '../../../../src/mapEditor/views/commandList/commandListResources.ts';
import { EventWindowView } from '../../../../src/mapEditor/views/EventWindowView.tsx';
import { eventWindowMap, TARGET } from '../../support/eventWindowFixtures.ts';

// what the command list was handed for a tone's preview, each time it drew.
const seen = vi.hoisted(() => ({ previews: [] as (TonePreviewMap | null)[] }));

// the command list is proved in its own tests; here it only notes the map its tone previews would draw from.
vi.mock('../../../../src/mapEditor/views/commandList/CommandList.tsx', async (importOriginal) =>
{
  const { useContext } = await import('react');
  const { TonePreviewContext } = await import('../../../../src/mapEditor/views/commandList/commandListResources.ts');
  return {
    ...await importOriginal<object>(),
    CommandList: () =>
    {
      seen.previews.push(useContext(TonePreviewContext));
      return null;
    },
  };
});

/*
 * A tone's preview in an event window shows the event's own map around the event, so the event window hands its
 * command list the map the window holds and the tile the event stands on, and hands over the new tile once the event
 * moves. The fixture's event 2 stands at 1, 0, between events 1 and 3, so a tile taken from a neighbour shows.
 */
describe('EventWindowView tone preview', () =>
{
  /**
   * Renders the event window over a hub holding the fixture map.
   * @returns {DocumentHub} The hub.
   */
  const renderWindow = (): DocumentHub =>
  {
    const map = eventWindowMap();
    const hub = new DocumentHub({
      clientId: 'event-window',
      store: { load: vi.fn(async () => map as unknown as JsonValue), save: vi.fn(async () => undefined) },
    });
    hub.adopt(mapDocumentKey(TARGET.mapId), map as unknown as JsonValue);
    const catalog = new CommandCatalog();
    registerBuiltInCommands(catalog);
    const services = {
      hub,
      catalog,
      commandEditors: new CommandEditorRegistry(),
      api: null,
      pluginHeaders: new PluginHeaderStore(),
      loadCommandResources: async () => undefined,
      openDocument: vi.fn(async () => undefined),
      shell: new WindowShell({ channel: null, origin: 'http://ui', openWindow: () => null }),
      modules: new PluginModuleRegistry(new CommandCatalog()),
    } as unknown as MapEditorServices;
    render(
      <MapEditorServicesProvider services={services}>
        <SoundPlayerContext.Provider value={vi.fn()}>
          <EventWindowView mapId={TARGET.mapId} eventId={TARGET.eventId}/>
        </SoundPlayerContext.Provider>
      </MapEditorServicesProvider>
    );
    return hub;
  };

  /**
   * Lets the window's loads settle.
   * @returns {Promise<void>} Settles once they have.
   */
  const settle = async (): Promise<void> =>
  {
    await act(async () =>
    {
      await new Promise(resolve =>
      {
        setTimeout(resolve, 0);
      });
    });
  };

  it('hands the command list the map the window holds and the tile the event stands on', async () =>
  {
    // Arrange.
    seen.previews.length = 0;
    const hub = renderWindow();

    // Act.
    await settle();

    // Assert.
    const preview = seen.previews.at(-1) as TonePreviewMap;
    expect([ preview.map === hub.map(mapDocumentKey(TARGET.mapId)), preview.cell ])
      .toStrictEqual([ true, { x: 1, y: 0 } ]);
  });

  it('hands over the tile the event moved to', async () =>
  {
    // Arrange.
    seen.previews.length = 0;
    const hub = renderWindow();
    await settle();

    // Act.
    act(() =>
    {
      hub.edit('Move event', [ mapHistoryKey(TARGET.mapId) ], tx =>
      {
        tx.set(mapDocumentKey(TARGET.mapId), [ 'events', TARGET.eventId, 'x' ], 3);
        tx.set(mapDocumentKey(TARGET.mapId), [ 'events', TARGET.eventId, 'y' ], 2);
      });
    });

    // Assert.
    const preview = seen.previews.at(-1) as TonePreviewMap;
    expect(preview.cell)
      .toStrictEqual({ x: 3, y: 2 });
  });
});
