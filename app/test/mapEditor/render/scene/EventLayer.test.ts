import { TextureSource, type Container, type Sprite, type Text } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { createEventPage, createMapEvent } from '../../../../src/mapEditor/core/model/eventModel.ts';
import { MapDocument } from '../../../../src/mapEditor/core/model/MapDocument.ts';
import type { RmmzMapEvent } from '../../../../src/mapEditor/core/model/rmmzTypes.ts';
import type { PageShown, ShownPageReader } from '../../../../src/mapEditor/core/pageRule/ShownPages.ts';
import type { FootprintReader, TextureImage } from '../../../../src/mapEditor/core/renderer/MapRenderer.ts';
import type { PlayerStart } from '../../../../src/mapEditor/core/system/playerStart.ts';
import { EventLayer, FADED_ALPHA, type AlphaReader } from '../../../../src/mapEditor/render/scene/EventLayer.ts';
import { GHOST_ALPHA } from '../../../../src/mapEditor/render/scene/GhostTiles.ts';
import { START_BADGE_TEXT } from '../../../../src/mapEditor/render/scene/startBadge.ts';
import { buildMapJson } from '../../support/fixtures.ts';

/*
 * Events draw in the engine's order: split by priority into the group below characters, the group with them (under
 * the star tiles) and the group above them, and inside each group lower on screen over higher, then later id over
 * earlier, as the engine's tilemap sorts its sprites. The pointer finds events by that same order, so a click lands on
 * the sprite drawn on top, and only on a pixel that sprite draws: a frame is mostly clear around its figure (a tree on
 * a big sheet is nearly two tiles by four), and a click on the clear part belongs to whatever shows through it. A sheet
 * whose pixels cannot be read counts as solid. Tile-image events build without loading anything, and character sheets
 * load from stand-ins, so none of this needs a GPU.
 */

/**
 * Builds a tile-image event: B tile 1, standing at a cell with a priority.
 * @param {number} id The event id.
 * @param {number} x The column.
 * @param {number} y The row.
 * @param {number} priorityType 0 below characters, 1 with them, 2 above them.
 * @returns {RmmzMapEvent} The event.
 */
const tileEvent = (id: number, x: number, y: number, priorityType: number): RmmzMapEvent =>
{
  const event = createMapEvent(id, x, y);
  event.pages[0].image = { ...event.pages[0].image, tileId: 1, characterName: '' };
  event.pages[0].priorityType = priorityType;
  return event;
};

/**
 * Draws events on an empty 4x4 map whose tileset has a B sheet.
 * @param {RmmzMapEvent[]} events The events, ids 1 up in order.
 * @returns {EventLayer} The layer, built.
 */
const drawEvents = (events: RmmzMapEvent[]): EventLayer =>
{
  const json = buildMapJson();
  json.width = 4;
  json.height = 4;
  json.data = new Array<number>(4 * 4 * 6).fill(0);
  json.events = [ null, ...events ];
  const layer = new EventLayer(() => undefined);
  const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
  layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images: null, tileSize: 48 });
  return layer;
};

/**
 * Lists the event ids a group draws, first drawn first.
 * @param {Container} group The group.
 * @returns {(number | undefined)[]} The ids.
 */
const idsOf = (group: Container): (number | undefined)[] =>
{
  return group.children.map(child => (child as Container & { eventId?: number }).eventId);
};

describe('EventLayer', () =>
{
  it('groups events by priority, and orders each group by the row it stands on, then by id', () =>
  {
    // Arrange: with characters, 1 on row 2, then 2 and 3 side by side on row 1; 4 below characters; 5 above them.
    const events = [ tileEvent(1, 0, 2, 1), tileEvent(2, 1, 1, 1), tileEvent(3, 2, 1, 1), tileEvent(4, 0, 0, 0), tileEvent(5, 1, 0, 2) ];

    // Act.
    const layer = drawEvents(events);

    // Assert: row 1 draws before row 2, and on one row the earlier id draws first.
    expect([ idsOf(layer.below), idsOf(layer.same), idsOf(layer.above) ])
      .toStrictEqual([ [ 4 ], [ 2, 3, 1 ], [ 5 ] ]);
  });

  it('finds the event drawn on top on the tile clicked: above characters first, then the later of two on one tile', () =>
  {
    // Arrange: on (1, 1) one event with characters and one above them; on (2, 2) two with characters; on (3, 3) one
    // below characters; nothing on (0, 3).
    const layer = drawEvents([
      tileEvent(1, 1, 1, 1),
      tileEvent(2, 1, 1, 2),
      tileEvent(3, 2, 2, 1),
      tileEvent(4, 2, 2, 1),
      tileEvent(5, 3, 3, 0),
    ]);

    // Act: the middle of each of those cells, in world pixels, at the game's own scale.
    const found = [ [ 1, 1 ], [ 2, 2 ], [ 3, 3 ], [ 0, 3 ] ].map(([ x, y ]) => layer.eventAt(x * 48 + 24, y * 48 + 24, 1));

    // Assert.
    expect(found)
      .toStrictEqual([ 2, 4, 5, null ]);
  });

  describe('eventAt over character sheets', () =>
  {
    /*
     * As on Map301: a tree from a big sheet, 282 by 760 so its frame is 94 by 190, stands on 2, 4, and its frame reaches
     * up and right over an orc on 3, 3, whose 72 by 72 frame it draws over, standing lower on screen. The tree's frame
     * spans 73 to 167 across and 44 to 234 down; the orc's, 132 to 204 and 114 to 186. Where the tree draws only a
     * column 24 pixels wide down the middle of its frame, it covers 108 to 132 across; the orc draws every pixel of its
     * frame. A character counts as drawn small on screen below 32 CSS pixels on its longer side: at a quarter of the
     * game's scale the orc is 18 and the tree 47.5; at a twentieth both are small.
     */
    const TREE = { width: 282, height: 760 };
    const ORC = { width: 864, height: 576 };

    /**
     * Builds an event with a character image, priority with characters.
     * @param {number} id The event id.
     * @param {number} x The column.
     * @param {number} y The row.
     * @param {string} characterName The sheet.
     * @returns {RmmzMapEvent} The event.
     */
    const characterEvent = (id: number, x: number, y: number, characterName: string): RmmzMapEvent =>
    {
      const event = createMapEvent(id, x, y);
      event.pages[0].image = { ...event.pages[0].image, characterName, characterIndex: 0, tileId: 0 };
      event.pages[0].priorityType = 1;
      return event;
    };

    /**
     * Draws events on an empty 6x6 map whose tileset has a B sheet, their character sheets loaded from stand-ins and
     * their pixels read through a reader.
     * @param {AlphaReader} readAlpha How a sheet's pixels read.
     * @param {RmmzMapEvent[]} events The events, ids 1 up in order; left out, the tree and then the orc.
     * @returns {Promise<EventLayer>} The layer, once the sheets have loaded.
     */
    const drawCharacters = async (
      readAlpha: AlphaReader,
      events: RmmzMapEvent[] = [ characterEvent(1, 2, 4, '$tree'), characterEvent(2, 3, 3, 'orc') ]): Promise<EventLayer> =>
    {
      const json = buildMapJson();
      json.width = 6;
      json.height = 6;
      json.data = new Array<number>(6 * 6 * 6).fill(0);
      json.events = [ null, ...events ];
      const characters: Record<string, object> = { $tree: TREE, orc: ORC };
      const images = { image: async (_folder: string, name: string) => characters[name] as TextureImage };
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      const layer = new EventLayer(() => undefined, readAlpha);
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images, tileSize: 48 });

      // the sheets load on a later turn, and the sprites are rebuilt with them.
      await new Promise(resolve =>
      {
        setTimeout(resolve, 0);
      });
      return layer;
    };

    /**
     * Reads the tree's sheet as clear but for the column it draws, and every other sheet as solid.
     * @param {TextureSource} source The sheet.
     * @param {number} x The pixel's column in the sheet.
     * @returns {number} The pixel's alpha.
     */
    const treeColumn = (source: TextureSource, x: number): number =>
    {
      if (source.resource !== TREE)
      {
        return 255;
      }

      return x >= 35 && x < 59 ? 255 : 0;
    };

    /**
     * Reads every pixel of every sheet as solid, so each frame draws all of itself.
     * @returns {number} The pixel's alpha.
     */
    const solid = (): number => 255;

    it('passes a point on the clear part of a frame drawn on top to the sprite showing through it', async () =>
    {
      // Arrange: 150, 160 lies in both frames, on the tree's clear part and on the orc.
      const layer = await drawCharacters(treeColumn);

      // Act: at the game's own scale, where both are drawn big.
      const found = layer.eventAt(150, 160, 1);

      // Assert.
      expect(found)
        .toBe(2);
    });

    it('finds the sprite drawn on top on a pixel it draws, and nothing on a clear part with nothing showing through', async () =>
    {
      // Arrange: 120, 180 lies on the tree's column, over the orc's frame; 80, 60 on the tree's clear part, over
      // nothing.
      const layer = await drawCharacters(treeColumn);

      // Act.
      const found = [ layer.eventAt(120, 180, 1), layer.eventAt(80, 60, 1) ];

      // Assert.
      expect(found)
        .toStrictEqual([ 1, null ]);
    });

    it('counts a whole frame as solid where its sheet\'s pixels cannot be read', async () =>
    {
      // Arrange: a reader that can read nothing.
      const layer = await drawCharacters(() => null);

      // Act: the same point on the tree's clear part, over the orc.
      const found = layer.eventAt(150, 160, 1);

      // Assert.
      expect(found)
        .toBe(1);
    });

    it('finds a character drawn small by its tile, even where a big sprite draws over it, and the big one by its pixels', async () =>
    {
      // Arrange: the tree draws every pixel of its frame; 150, 160 lies on the orc's tile under the tree, 100, 60 on
      // the empty tile 2, 1 under the tree, and 230, 160 on the empty tile 4, 3 beside the orc, outside both frames.
      const layer = await drawCharacters(solid);

      // Act: the orc's tile at the game's own scale, where the orc is big too, then each point at a quarter of it.
      const found = [ layer.eventAt(150, 160, 1), layer.eventAt(150, 160, 0.25), layer.eventAt(100, 60, 0.25), layer.eventAt(230, 160, 0.25) ];

      // Assert.
      expect(found)
        .toStrictEqual([ 1, 2, 1, null ]);
    });

    it('finds every event by its tile zoomed far out, even a tree under another tree\'s frame, and nothing beside', async () =>
    {
      // Arrange: a second tree on 2, 2, under the first's frame, which draws over it; both draw every pixel. 120, 120
      // lies on the second tree's tile; 170, 120 on the empty tile 3, 2, outside both frames.
      const layer = await drawCharacters(solid, [ characterEvent(1, 2, 4, '$tree'), characterEvent(2, 2, 2, '$tree') ]);

      // Act: the second tree's tile at a quarter of the game's scale, where both trees are big, then at a twentieth.
      const found = [ layer.eventAt(120, 120, 0.25), layer.eventAt(120, 120, 0.05), layer.eventAt(170, 120, 0.05) ];

      // Assert.
      expect(found)
        .toStrictEqual([ 1, 2, null ]);
    });

    it('finds a tile image by its tile at any zoom, even on a clear pixel under a big sprite drawing over it', async () =>
    {
      // Arrange: a tile image on 2, 2, whose tile reads clear, under the tree, which draws every pixel. 120, 120 lies on
      // the tile image's tile; 150, 120 on the empty tile 3, 2 under the tree.
      const tileClear = (source: TextureSource): number => (source.resource === TREE ? 255 : 0);
      const layer = await drawCharacters(tileClear, [ characterEvent(1, 2, 4, '$tree'), tileEvent(2, 2, 2, 1) ]);

      // Act: at the game's own scale, where the tree is big.
      const found = [ layer.eventAt(120, 120, 1), layer.eventAt(150, 120, 1) ];

      // Assert.
      expect(found)
        .toStrictEqual([ 2, 1 ]);
    });
  });

  describe('markChanged and flushChanges', () =>
  {
    /**
     * Draws events on an empty 4x4 map, keeping the document so a test can change it.
     * @param {RmmzMapEvent[]} events The events, ids 1 up in order.
     * @returns {{ layer: EventLayer, document: MapDocument, redraws: () => number }} The layer, its map, and how often it
     * asked for a frame.
     */
    const drawnMap = (events: RmmzMapEvent[]) =>
    {
      const json = buildMapJson();
      json.width = 4;
      json.height = 4;
      json.data = new Array<number>(4 * 4 * 6).fill(0);
      json.events = [ null, ...events ];
      const document = MapDocument.fromJson('map:1', json);
      let redraws = 0;
      const layer = new EventLayer(() =>
      {
        redraws += 1;
      });
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      layer.setContext({ document, flags: [], sheets, images: null, tileSize: 48 });
      return { layer, document, redraws: () => redraws };
    };

    it('redraws a changed event only once flushed, in its new place in the order, asking for a frame at once', () =>
    {
      // Arrange: with characters, 1 on row 2 and 2 on row 1; event 1 then moves up to row 0.
      const { layer, document, redraws } = drawnMap([ tileEvent(1, 0, 2, 1), tileEvent(2, 1, 1, 1) ]);
      const before = redraws();
      document.apply(document.setPatch([ 'events', 1, 'y' ], 0));

      // Act.
      layer.markChanged(1);
      const pending = idsOf(layer.same);
      const flushed = layer.flushChanges();

      // Assert: the frame was asked for as the change came, and the order changed only with the flush.
      expect([ redraws() - before, pending, flushed, idsOf(layer.same), layer.flushChanges() ])
        .toStrictEqual([ 1, [ 2, 1 ], true, [ 1, 2 ], false ]);
    });

    it('rebuilds every event when the list itself changed, dropping the ones gone', () =>
    {
      // Arrange: event 2 is removed; event 3 stays.
      const { layer, document } = drawnMap([ tileEvent(1, 0, 2, 1), tileEvent(2, 1, 1, 1), tileEvent(3, 2, 3, 1) ]);
      document.apply(document.removeEventPatch(2));

      // Act.
      layer.markChanged(3);
      layer.markChanged(null);
      layer.markChanged(1);
      const flushed = layer.flushChanges();

      // Assert.
      expect([ flushed, idsOf(layer.same) ])
        .toStrictEqual([ true, [ 1, 3 ] ]);
    });
  });

  describe('setGhosts', () =>
  {
    const brick = { tileId: 1, characterName: '', direction: 2, pattern: 0, characterIndex: 0 };
    const crate = { tileId: 2, characterName: '', direction: 2, pattern: 0, characterIndex: 0 };

    it('moves the ghost sprites already on show when the same ghosts move, rather than building new ones', () =>
    {
      // Arrange: two ghosts of the same picture, dragged one tile down.
      const layer = drawEvents([]);
      layer.setGhosts([ { x: 0, y: 0, image: brick, priorityType: 1 }, { x: 1, y: 0, image: brick, priorityType: 1 } ]);
      const shown = [ ...layer.ghosts.children ];

      // Act.
      layer.setGhosts([ { x: 0, y: 1, image: brick, priorityType: 1 }, { x: 1, y: 1, image: brick, priorityType: 1 } ]);

      // Assert: the same sprites, now one tile lower, standing at the bottom middle of their tiles.
      const [ first, second ] = layer.ghosts.children;
      expect([ first === shown[0], second === shown[1], [ first.x, first.y ], [ second.x, second.y ] ])
        .toStrictEqual([ true, true, [ 24, 96 ], [ 72, 96 ] ]);
    });

    it('builds the ghosts afresh when one looks different, and clears them when none are asked for', () =>
    {
      // Arrange.
      const layer = drawEvents([]);
      layer.setGhosts([ { x: 0, y: 0, image: brick, priorityType: 1 }, { x: 1, y: 0, image: brick, priorityType: 1 } ]);
      const shown = [ ...layer.ghosts.children ];

      // Act.
      layer.setGhosts([ { x: 0, y: 0, image: brick, priorityType: 1 }, { x: 1, y: 0, image: crate, priorityType: 1 } ]);
      const rebuilt = [ ...layer.ghosts.children ];
      layer.setGhosts([]);

      // Assert.
      expect([ rebuilt.length, rebuilt.some(child => shown.includes(child)), layer.ghosts.children.length ])
        .toStrictEqual([ 2, false, 0 ]);
    });
  });

  describe('markers', () =>
  {
    /*
     * An event whose page draws no picture would be invisible, so it draws a marker: a sprite cut from the marker atlas,
     * standing on its tile's middle in a group of its own over every sprite, its symbol picked by the classifier handed
     * over. A sheet still loading shows nothing yet; a sheet that turns out missing shows the marker. Markers keep their
     * size from 50% zoom in and grow past it to stay readable, and zoomed far out a click on the part spilling onto a
     * tile no event stands on picks the marker's event, while markers show.
     */
    const ATLAS = new TextureSource({ width: 512, height: 512 });

    /**
     * The scale a marker sprite draws at, at its own size: 40 world pixels for the atlas's 112-pixel square.
     */
    const OWN_SIZE = 40 / 112;

    /**
     * Builds an event with no picture, on a cell, starting on a trigger.
     * @param {number} id The event id.
     * @param {number} x The column.
     * @param {number} y The row.
     * @param {number} trigger The page's trigger.
     * @returns {RmmzMapEvent} The event.
     */
    const blankEvent = (id: number, x: number, y: number, trigger = 0): RmmzMapEvent =>
    {
      const event = createMapEvent(id, x, y);
      event.pages[0].trigger = trigger;
      return event;
    };

    /**
     * Draws events on an empty 4x4 map whose tileset has a B sheet, with a marker atlas to cut markers from.
     * @param {RmmzMapEvent[]} events The events, ids 1 up in order.
     * @param {(folder: string, name: string) => Promise<TextureImage | null>} image Loads character sheets; left out,
     * none can load.
     * @returns {EventLayer} The layer, built.
     */
    const drawMarked = (events: RmmzMapEvent[], image?: (folder: string, name: string) => Promise<TextureImage | null>): EventLayer =>
    {
      const json = buildMapJson();
      json.width = 4;
      json.height = 4;
      json.data = new Array<number>(4 * 4 * 6).fill(0);
      json.events = [ null, ...events ];
      const layer = new EventLayer(() => undefined);
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      const images = image === undefined ? null : { image };
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images, tileSize: 48, markerAtlas: () => ATLAS });
      return layer;
    };

    /**
     * Reads what each marker shows: its event, where it stands, the frame of the atlas it is cut from, and its scale.
     * @param {Container} group The markers or the ghosts.
     * @returns {(number | undefined | number[])[][]} One row per marker.
     */
    const markersIn = (group: Container) =>
    {
      return group.children.map(child =>
      {
        const { frame } = (child as Sprite).texture;
        return [ (child as Container & { eventId?: number }).eventId, [ child.x, child.y ], [ frame.x, frame.y ], Number(child.scale.x.toFixed(4)) ];
      });
    };

    it('draws a marker for each event that draws no picture, lower rows on top, and none for one that does', () =>
    {
      // Arrange: on parallel at 3, 2; a tile image at 0, 0; on the action button at 1, 1; on autorun at 2, 1.
      const events = [ blankEvent(1, 3, 2, 4), tileEvent(2, 0, 0, 1), blankEvent(3, 1, 1, 0), blankEvent(4, 2, 1, 3) ];

      // Act.
      const layer = drawMarked(events);

      // Assert: row 1's two by id, then row 2's; each on its tile's middle, cut from its trigger's frame, at its own size.
      const own = Number(OWN_SIZE.toFixed(4));
      expect([ markersIn(layer.markers), layer.markerCount, layer.spriteCount ])
        .toStrictEqual([
          [
            [ 3, [ 72, 72 ], [ 256, 128 ], own ],
            [ 4, [ 120, 72 ], [ 128, 256 ], own ],
            [ 1, [ 168, 120 ], [ 256, 256 ], own ],
          ],
          3,
          1,
        ]);
    });

    it('draws no marker without a marker atlas to cut one from', () =>
    {
      // Arrange: the layer as the other tests here draw it, with no atlas handed over.

      // Act.
      const layer = drawEvents([ blankEvent(1, 0, 0) ]);

      // Assert.
      expect(layer.markerCount)
        .toBe(0);
    });

    it('shows nothing while a character sheet loads, and the marker once the sheet turns out missing', async () =>
    {
      // Arrange: an event drawing with a sheet the project does not have, which loads on a later turn.
      const event = createMapEvent(1, 2, 2);
      event.pages[0].image = { ...event.pages[0].image, characterName: 'missing', characterIndex: 0 };
      const layer = drawMarked([ event ], async () => null);
      const whileLoading = layer.markerCount;

      // Act.
      await new Promise(resolve =>
      {
        setTimeout(resolve, 0);
      });

      // Assert.
      expect([ whileLoading, markersIn(layer.markers).map(row => row[0]), layer.spriteCount ])
        .toStrictEqual([ 0, [ 1 ], 0 ]);
    });

    it('shows an event with no pages at all by the action button\'s marker', () =>
    {
      // Arrange.
      const event = { ...createMapEvent(1, 0, 3), pages: [] };

      // Act.
      const layer = drawMarked([ event ]);

      // Assert.
      expect(markersIn(layer.markers).map(row => row.slice(0, 3)))
        .toStrictEqual([ [ 1, [ 24, 168 ], [ 256, 128 ] ] ]);
    });

    it('picks each marker\'s symbol through the classifier handed over, redrawing them with a new one once flushed', () =>
    {
      // Arrange: an event on the action button, then a classifier calling every event on map 1 a battler.
      const layer = drawMarked([ blankEvent(1, 0, 0) ]);
      const asked: number[] = [];
      layer.setMarkerClassifier((_event, mapId) =>
      {
        asked.push(mapId);
        return 'battler';
      });
      const pending = markersIn(layer.markers).map(row => row[2]);

      // Act.
      const flushed = layer.flushChanges();

      // Assert: the action button's frame until the flush, then the battler's, asked about map 1.
      expect([ pending, flushed, markersIn(layer.markers).map(row => row[2]), asked ])
        .toStrictEqual([ [ [ 256, 128 ] ], true, [ [ 0, 128 ] ], [ 1 ] ]);
    });

    it('keeps markers their own size from 50% zoom in, and grows them further out, ghosts included', () =>
    {
      // Arrange: a marked event, and its ghost being dragged.
      const layer = drawMarked([ blankEvent(1, 0, 0) ]);
      const blank = createMapEvent(1, 0, 0).pages[0].image;
      layer.setGhosts([ { x: 1, y: 1, image: blank, priorityType: 0, eventId: 1 } ]);

      // Act: half the game's scale, then a quarter of it.
      layer.setZoom(0.5);
      const half = [ layer.markers.children[0].scale.x, layer.ghosts.children[0].scale.x ];
      layer.setZoom(0.25);

      // Assert: their own size at half, twice it at a quarter.
      const scales = [ ...half, layer.markers.children[0].scale.x, layer.ghosts.children[0].scale.x ];
      expect(scales.map(scale => Number((scale / OWN_SIZE).toFixed(4))))
        .toStrictEqual([ 1, 1, 2, 2 ]);
    });

    it('finds a marker by its tile, and zoomed far out by the part spilling onto a tile no event stands on, while shown', () =>
    {
      // Arrange: a marked event on 1, 1 and a tile image on 2, 1. At a tenth of the game's scale a marker draws five
      // times its size, 200 world pixels across, so from 1, 1 it spills over both 0, 1 and 2, 1.
      const layer = drawMarked([ blankEvent(1, 1, 1), tileEvent(2, 2, 1, 1) ]);
      layer.setZoom(0.1);
      const points = [ [ 72, 72 ], [ 24, 72 ], [ 120, 72 ] ];

      // Act: the marker's own tile, the empty tile beside it, and the tile image's tile; then the empty tile with the
      // markers hidden.
      const shown = points.map(([ x, y ]) => layer.eventAt(x, y, 0.1));
      layer.markers.visible = false;
      const hidden = layer.eventAt(24, 72, 0.1);

      // Assert: the tile image keeps its own tile under the spill.
      expect([ shown, hidden ])
        .toStrictEqual([ [ 1, 1, 2 ], null ]);
    });

    it('keeps the spill to the zoom: at the game\'s own scale the tile beside a marker picks nothing', () =>
    {
      // Arrange: a marked event on 1, 1.
      const layer = drawMarked([ blankEvent(1, 1, 1) ]);
      layer.setZoom(1);

      // Act: the marker's own tile, and the empty tile beside it.
      const found = [ layer.eventAt(72, 72, 1), layer.eventAt(24, 72, 1) ];

      // Assert.
      expect(found)
        .toStrictEqual([ 1, null ]);
    });

    it('shows a dragged event that draws no picture by its marker, see-through, moved rather than rebuilt', () =>
    {
      // Arrange: an autorun event on 0, 0, dragged; and a ghost naming no event on the map.
      const layer = drawMarked([ blankEvent(1, 0, 0, 3) ]);
      const blank = createMapEvent(1, 0, 0).pages[0].image;
      layer.setGhosts([ { x: 1, y: 1, image: blank, priorityType: 0, eventId: 1 }, { x: 2, y: 2, image: blank, priorityType: 0 } ]);
      const [ built ] = layer.ghosts.children;

      // Act: dragged a tile further.
      layer.setGhosts([ { x: 2, y: 1, image: blank, priorityType: 0, eventId: 1 }, { x: 3, y: 2, image: blank, priorityType: 0 } ]);

      // Assert: one ghost marker, the same sprite, on 2, 1's middle, cut from autorun's frame, at the ghosts' opacity;
      // the ghost of no event draws nothing.
      const [ ghost ] = layer.ghosts.children;
      expect([ layer.ghosts.children.length, ghost === built, [ ghost.x, ghost.y ], [ (ghost as Sprite).texture.frame.x, (ghost as Sprite).texture.frame.y ], ghost.alpha ])
        .toStrictEqual([ 1, true, [ 120, 72 ], [ 128, 256 ], GHOST_ALPHA ]);
    });
  });

  describe('pages', () =>
  {
    /*
     * Each event draws the page the page rule shows at the clock's time: its picture, its priority and, for a page
     * drawing no picture, the marker of that page's trigger. An event no page holds for draws its first page faded,
     * picture and marker alike, and a click still finds it, until faded events are hidden, when it draws nothing and no
     * click finds it. A ghost of an event on the map draws as that event draws, and a sheet that loads redraws every
     * event and ghost drawing with it on the page it shows.
     */
    const ATLAS = new TextureSource({ width: 512, height: 512 });

    /**
     * Reads pages as given by id: a page to draw, faded or not; events not named draw their first page.
     * @param {Record<number, PageShown>} byId The page each event shows.
     * @returns {ShownPageReader} The reader.
     */
    const pagesOf = (byId: Record<number, PageShown>): ShownPageReader => ({ shownPage: shown => byId[shown.id] ?? { index: 0, faded: false } });

    /**
     * Draws events on an empty 4x4 map whose tileset has a B sheet, with a marker atlas, the pages given, and character
     * sheets loaded by a loader when one is given.
     * @param {RmmzMapEvent[]} events The events, ids 1 up in order.
     * @param {ShownPageReader} pages The page each event shows.
     * @param {(folder: string, name: string) => Promise<TextureImage | null>} image Loads character sheets; left out,
     * none can load.
     * @returns {EventLayer} The layer, built.
     */
    const drawPaged = (events: RmmzMapEvent[], pages: ShownPageReader, image?: (folder: string, name: string) => Promise<TextureImage | null>): EventLayer =>
    {
      const json = buildMapJson();
      json.width = 4;
      json.height = 4;
      json.data = new Array<number>(4 * 4 * 6).fill(0);
      json.events = [ null, ...events ];
      const layer = new EventLayer(() => undefined, () => 255);
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      const images = image === undefined ? null : { image };
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images, tileSize: 48, markerAtlas: () => ATLAS, pages });
      return layer;
    };

    /**
     * An event whose first page draws no picture on the action button, and whose second draws B tile 2 above characters.
     * @param {number} id The event id.
     * @param {number} x The column.
     * @param {number} y The row.
     * @returns {RmmzMapEvent} The event.
     */
    const lampAt = (id: number, x: number, y: number): RmmzMapEvent =>
    {
      const lamp = createMapEvent(id, x, y);
      const lit = { ...createEventPage(), priorityType: 2, image: { ...createEventPage().image, tileId: 2 } };
      return { ...lamp, pages: [ lamp.pages[0], lit ] };
    };

    it('draws each event\'s picture and priority from the page it shows, and its first page without a page rule', () =>
    {
      // Arrange: a lamp at 1, 1 showing its lit second page, and one at 2, 2 drawn with no page rule.
      const shown = drawPaged([ lampAt(1, 1, 1) ], pagesOf({ 1: { index: 1, faded: false } }));
      const plain = drawEvents([ lampAt(1, 2, 2) ]);

      // Act.
      const drawn = [ [ idsOf(shown.above), shown.markerCount, shown.spriteCount ], [ idsOf(plain.above), plain.markerCount, plain.spriteCount ] ];

      // Assert: the lit lamp a tile above characters; the plain one its first page, a marker drawn nowhere without an
      // atlas.
      expect(drawn)
        .toStrictEqual([ [ [ 1 ], 0, 1 ], [ [], 0, 0 ] ]);
    });

    it('marks an event drawing no picture by the trigger of the page it shows', () =>
    {
      // Arrange: an event on the action button on its first page, and on autorun on its second, which it shows.
      const story = createMapEvent(1, 0, 0);
      const autorun = { ...createEventPage(), trigger: 3 };
      const layer = drawPaged([ { ...story, pages: [ story.pages[0], autorun ] } ], pagesOf({ 1: { index: 1, faded: false } }));

      // Act.
      const [ marker ] = layer.markers.children as Sprite[];

      // Assert: autorun's frame of the atlas.
      expect([ marker.texture.frame.x, marker.texture.frame.y ])
        .toStrictEqual([ 128, 256 ]);
    });

    it('draws an event no page holds for faded, picture and marker alike, where a click still finds it', () =>
    {
      // Arrange: a lamp at 1, 1 and an event drawing no picture at 3, 3, neither held for by any page.
      const faded = { index: 0, faded: true };
      const layer = drawPaged([ lampAt(1, 1, 1), createMapEvent(2, 3, 3) ], pagesOf({ 1: { index: 1, faded: false }, 2: faded }));
      const [ marker ] = layer.markers.children;

      // Act.
      const found = [ layer.eventAt(72, 72, 1), layer.eventAt(168, 168, 1) ];

      // Assert: the lamp drawn plainly, the other faded, both found.
      expect([ layer.above.children[0].alpha, marker.alpha, marker.visible, layer.fadedCount, found ])
        .toStrictEqual([ 1, FADED_ALPHA, true, 1, [ 1, 2 ] ]);
    });

    it('hides an event no page holds for while faded events are hidden, where no click finds it, and shows it again', () =>
    {
      // Arrange: a lamp held for by no page, drawing its first page's tile; and a lamp at 2, 2 showing its lit page.
      const tileFirst = { ...lampAt(1, 1, 1), pages: [ { ...createEventPage(), image: { ...createEventPage().image, tileId: 1 } } ] };
      const layer = drawPaged([ tileFirst, lampAt(2, 2, 2) ], pagesOf({ 1: { index: 0, faded: true }, 2: { index: 1, faded: false } }));
      const [ fadedRoot ] = layer.below.children;

      // Act: hidden, asked twice, then shown again.
      layer.setFadedShown(false);
      layer.setFadedShown(false);
      const hidden = [ fadedRoot.visible, layer.eventAt(72, 72, 1), layer.eventAt(120, 120, 1) ];
      layer.setFadedShown(true);

      // Assert: hidden and found by nothing, the lit lamp still found; then drawn faded again.
      expect([ hidden, fadedRoot.visible, fadedRoot.alpha, layer.eventAt(72, 72, 1) ])
        .toStrictEqual([ [ false, null, 2 ], true, FADED_ALPHA, 1 ]);
    });

    it('builds an event no page holds for hidden while faded events are hidden', () =>
    {
      // Arrange: faded events hidden before an event no page holds for is drawn.
      const layer = drawPaged([], pagesOf({}));
      layer.setFadedShown(false);
      const json = buildMapJson();
      json.width = 4;
      json.height = 4;
      json.data = new Array<number>(4 * 4 * 6).fill(0);
      json.events = [ null, createMapEvent(1, 0, 0) ];
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];

      // Act.
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images: null, tileSize: 48, markerAtlas: () => ATLAS, pages: pagesOf({ 1: { index: 0, faded: true } }) });

      // Assert.
      expect([ layer.markers.children[0].visible, layer.eventAt(24, 24, 1) ])
        .toStrictEqual([ false, null ]);
    });

    it('drags a ghost of an event as the page it shows draws, and any other ghost as handed over', () =>
    {
      // Arrange: a lamp at 0, 0 showing its lit tile page, dragged with its first page's blank picture as the drag hands
      // it over; and a ghost of no event with that blank picture.
      const layer = drawPaged([ lampAt(1, 0, 0) ], pagesOf({ 1: { index: 1, faded: false } }));
      const blank = createEventPage().image;

      // Act: dragged to 1, 1, then a tile further.
      layer.setGhosts([ { x: 1, y: 1, image: blank, priorityType: 0, eventId: 1 }, { x: 3, y: 3, image: blank, priorityType: 0 } ]);
      layer.setGhosts([ { x: 2, y: 1, image: blank, priorityType: 0, eventId: 1 }, { x: 3, y: 3, image: blank, priorityType: 0 } ]);

      // Assert: one ghost, a picture rather than a marker, standing at the tile's foot.
      const [ ghost ] = layer.ghosts.children;
      expect([ layer.ghosts.children.length, ghost.children.length, [ ghost.x, ghost.y ] ])
        .toStrictEqual([ 1, 1, [ 120, 96 ] ]);
    });

    it('draws an event and its ghost from the page it shows once that page\'s sheet loads', async () =>
    {
      // Arrange: an event blank on its first page and an orc on its second, which it shows, dragged as its blank page.
      const orc = createMapEvent(1, 1, 1);
      const orcPage = { ...createEventPage(), priorityType: 1, image: { ...createEventPage().image, characterName: 'orc' } };
      const layer = drawPaged([ { ...orc, pages: [ orc.pages[0], orcPage ] } ], pagesOf({ 1: { index: 1, faded: false } }), async () => ({ width: 576, height: 384 }) as unknown as TextureImage);
      layer.setGhosts([ { x: 2, y: 2, image: createEventPage().image, priorityType: 0, eventId: 1 } ]);
      const loading = [ layer.spriteCount, layer.ghosts.children.length ];

      // Act.
      await new Promise(resolve =>
      {
        setTimeout(resolve, 0);
      });

      // Assert: nothing while the sheet loads; then the orc and its ghost drawn from it.
      expect([ loading, layer.spriteCount, layer.ghosts.children.length, layer.markerCount ])
        .toStrictEqual([ [ 0, 0 ], 1, 1, 0 ]);
    });
  });

  describe('footprints', () =>
  {
    /*
     * An event whose page covers more tiles than its own shows them as a footprint, read through the reader handed over
     * from the page it is shown with: the part on the map, joined to its marker, beneath the markers, larger footprints
     * first. A click anywhere inside one picks its event, after every event standing on the tile clicked, the smaller of
     * two overlapping footprints first, while footprints show. A footprint fades and hides with its event, and goes with
     * it; a new reader rebuilds every footprint once flushed; an area wholly off the map shows nothing.
     */
    const ATLAS = new TextureSource({ width: 512, height: 512 });

    /**
     * Reads a footprint from a page's comment written as two sizes, such as "4x1", as an exit pointing up, and none from
     * a page without such a comment.
     * @param {RmmzMapEvent} _event The event, which this reader does not need.
     * @param {number} _mapId The map, likewise.
     * @param {RmmzEventPage} page The page.
     * @returns {EventFootprint | null} The footprint.
     */
    const bySize: FootprintReader = (_event, _mapId, page) =>
    {
      const comment = page.list.find(each => each.code === 108);
      if (comment === undefined)
      {
        return null;
      }

      const [ width, height ] = String(comment.parameters[0]).split('x').map(Number);
      return { area: { width, height }, colour: 0x2e7d32, exit: 8 };
    };

    /**
     * Builds an event drawing no picture whose first page covers an area, written as a comment.
     * @param {number} id The event id.
     * @param {number} x The column.
     * @param {number} y The row.
     * @param {string} size The area, such as "4x1".
     * @returns {RmmzMapEvent} The event.
     */
    const areaEvent = (id: number, x: number, y: number, size: string): RmmzMapEvent =>
    {
      const event = createMapEvent(id, x, y);
      event.pages[0].list = [ { code: 108, indent: 0, parameters: [ size ] }, ...event.pages[0].list ];
      return event;
    };

    /**
     * Draws events on an empty 6x6 map, with a marker atlas, the footprint reader given, and the pages given.
     * @param {RmmzMapEvent[]} events The events, in their slots by id.
     * @param {ShownPageReader} pages The page each event is shown with; left out, its first.
     * @returns {EventLayer} The layer, built.
     */
    const drawAreas = (events: RmmzMapEvent[], pages?: ShownPageReader): EventLayer =>
    {
      const json = buildMapJson();
      json.width = 6;
      json.height = 6;
      json.data = new Array<number>(6 * 6 * 6).fill(0);
      json.events = Array.from({ length: Math.max(...events.map(each => each.id)) + 1 }, (_, id) => events.find(each => each.id === id) ?? null);
      const layer = new EventLayer(() => undefined, () => 255);
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      layer.setFootprintReader(bySize);
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets, images: null, tileSize: 48, markerAtlas: () => ATLAS, pages });
      return layer;
    };

    /**
     * Clicks the middle of each tile at the game's own scale, and reads the event each click picks.
     * @param {EventLayer} layer The layer.
     * @param {number[][]} tiles The tiles, column then row.
     * @returns {(number | null)[]} What each click picks.
     */
    const clicks = (layer: EventLayer, tiles: number[][]): (number | null)[] =>
    {
      return tiles.map(([ column, row ]) => layer.eventAt(column * 48 + 24, row * 48 + 24, 1));
    };

    it('shows a footprint for an event whose page covers more than its own tile, and none for one that does not', () =>
    {
      // Arrange: a 4 by 1 strip from 1, 2, and an event with no area at 0, 0.
      const events = [ areaEvent(1, 1, 2, '4x1'), createMapEvent(2, 0, 0) ];

      // Act.
      const layer = drawAreas(events);

      // Assert: one footprint, its event's, covering 1 to 4 on row 2; a drawing standing for it beneath the markers.
      expect([ layer.footprintCount, layer.footprintOf(1), layer.footprintOf(2), idsOf(layer.footprints), layer.footprints.children[0].constructor.name ])
        .toStrictEqual([ 1, { x: 1, y: 2, width: 4, height: 1 }, null, [ 1 ], 'Graphics' ]);
    });

    it('cuts a footprint at the map\'s edge, and shows nothing of an area wholly off the map', () =>
    {
      // Arrange: a 4 by 3 area from 4, 5 on the 6 by 6 map, and a 2 by 1 area from an event at 6, 0, past the right edge.
      const events = [ areaEvent(1, 4, 5, '4x3'), areaEvent(2, 6, 0, '2x1') ];

      // Act.
      const layer = drawAreas(events);

      // Assert.
      expect([ layer.footprintOf(1), layer.footprintOf(2), layer.footprintCount ])
        .toStrictEqual([ { x: 4, y: 5, width: 2, height: 1 }, null, 1 ]);
    });

    it('picks the event by a click anywhere inside its footprint, after an event standing on the tile, and nothing beside it', () =>
    {
      // Arrange: a 4 by 1 strip from 1, 2, with another event standing on 3, 2 inside it.
      const layer = drawAreas([ areaEvent(1, 1, 2, '4x1'), createMapEvent(2, 3, 2) ]);

      // Act: its own tile, the next, the other event's, the last, then just past each end, above and below.
      const picked = clicks(layer, [ [ 1, 2 ], [ 2, 2 ], [ 3, 2 ], [ 4, 2 ], [ 0, 2 ], [ 5, 2 ], [ 2, 1 ], [ 2, 3 ] ]);

      // Assert.
      expect(picked)
        .toStrictEqual([ 1, 1, 2, 1, null, null, null, null ]);
    });

    it('draws the smaller of two overlapping footprints over the larger, and picks it where both cover the tile', () =>
    {
      // Arrange: a 5 by 1 strip from 0, 0, and a 2 by 1 strip from 2, 0 inside it; the smaller has the lower id.
      const layer = drawAreas([ areaEvent(1, 2, 0, '2x1'), areaEvent(2, 0, 0, '5x1') ]);

      // Act.
      const picked = clicks(layer, [ [ 1, 0 ], [ 3, 0 ], [ 4, 0 ] ]);

      // Assert: the larger drawn first; the smaller found on the tile both cover, the larger on its own.
      expect([ idsOf(layer.footprints), picked ])
        .toStrictEqual([ [ 2, 1 ], [ 2, 1, 2 ] ]);
    });

    it('draws two footprints of one size by id, the later on top and found first where no event stands', () =>
    {
      // Arrange: two 3 by 1 strips on row 1, event 1 covering 1 to 3 and event 2 covering 0 to 2, so 2, 1 is covered by
      // both and stood on by neither.
      const layer = drawAreas([ areaEvent(1, 1, 1, '3x1'), areaEvent(2, 0, 1, '3x1') ]);

      // Act: the tile both cover, each end, and event 1's own tile, which event 2's footprint covers too.
      const picked = clicks(layer, [ [ 2, 1 ], [ 3, 1 ], [ 0, 1 ], [ 1, 1 ] ]);

      // Assert.
      expect([ idsOf(layer.footprints), picked ])
        .toStrictEqual([ [ 1, 2 ], [ 2, 1, 2, 1 ] ]);
    });

    it('picks nothing by a footprint while footprints are hidden', () =>
    {
      // Arrange: a 4 by 1 strip from 1, 2, its footprints hidden, as with the Events switch off.
      const layer = drawAreas([ areaEvent(1, 1, 2, '4x1') ]);
      layer.footprints.visible = false;

      // Act.
      const picked = clicks(layer, [ [ 3, 2 ] ]);

      // Assert.
      expect(picked)
        .toStrictEqual([ null ]);
    });

    it('fades a footprint with its event, and hides it out of a click\'s reach while faded events are hidden', () =>
    {
      // Arrange: a 4 by 1 strip no page holds for, and a 3 by 1 strip shown plainly.
      const pages: ShownPageReader = { shownPage: shown => ({ index: 0, faded: shown.id === 1 }) };
      const layer = drawAreas([ areaEvent(1, 1, 2, '4x1'), areaEvent(2, 1, 4, '3x1') ], pages);
      const [ fadedPrint, plainPrint ] = [ 1, 2 ].map(id => layer.footprints.children.find(child => (child as Container & { eventId?: number }).eventId === id) as Container);
      const shown = [ fadedPrint.alpha, plainPrint.alpha, clicks(layer, [ [ 3, 2 ] ]) ];

      // Act.
      layer.setFadedShown(false);

      // Assert: faded and found; then hidden and found by nothing, the plain one still found.
      expect([ shown, fadedPrint.visible, clicks(layer, [ [ 3, 2 ], [ 2, 4 ] ]) ])
        .toStrictEqual([ [ FADED_ALPHA, 1, [ 1 ] ], false, [ null, 2 ] ]);
    });

    it('shows the area of the page each event is shown with', () =>
    {
      // Arrange: an event covering 4 by 1 on its first page and 2 by 1 on its second, which it is shown with.
      const turned = areaEvent(1, 0, 0, '4x1');
      const second = { ...createEventPage(), list: [ { code: 108, indent: 0, parameters: [ '2x1' ] }, ...createEventPage().list ] };
      const layer = drawAreas([ { ...turned, pages: [ turned.pages[0], second ] } ], { shownPage: () => ({ index: 1, faded: false }) });

      // Act.
      const footprint = layer.footprintOf(1);

      // Assert.
      expect(footprint)
        .toStrictEqual({ x: 0, y: 0, width: 2, height: 1 });
    });

    it('lets go of a footprint when its event goes, and rebuilds every footprint with a new reader once flushed', () =>
    {
      // Arrange: two strips; the first changed to cover nothing beyond its tile, then a reader making every area 1 by 2.
      const layer = drawAreas([ areaEvent(1, 1, 2, '4x1'), areaEvent(2, 0, 4, '3x1') ]);
      const [ first ] = layer.footprints.children;
      layer.markChanged(1);
      layer.flushChanges();
      const rebuilt = [ layer.footprintCount, first.destroyed ];

      // Act.
      layer.setFootprintReader((event, mapId, page) =>
      {
        const read = bySize(event, mapId, page);
        return read === null ? null : { ...read, area: { width: 1, height: 2 } };
      });
      const before = layer.footprintOf(2);
      layer.flushChanges();

      // Assert: the first rebuilt as it was, its old drawing let go; the new reader's areas only once flushed.
      expect([ rebuilt, before, layer.footprintOf(1), layer.footprintOf(2) ])
        .toStrictEqual([ [ 2, true ], { x: 0, y: 4, width: 3, height: 1 }, { x: 1, y: 2, width: 1, height: 2 }, { x: 0, y: 4, width: 1, height: 2 } ]);
    });

    it('shows no footprint without a reader handed over', () =>
    {
      // Arrange: a strip on a layer never handed a reader.
      const json = buildMapJson();
      json.events = [ null, areaEvent(1, 0, 0, '3x1') ];
      const layer = new EventLayer(() => undefined);

      // Act.
      layer.setContext({ document: MapDocument.fromJson('map:1', json), flags: [], sheets: [], images: null, tileSize: 48 });

      // Assert.
      expect([ layer.footprintCount, layer.footprintOf(1) ])
        .toStrictEqual([ 0, null ]);
    });
  });

  describe('start', () =>
  {
    /*
     * On the map a new game starts on, the start's mark shows the party's leader standing on the start tile the way the
     * engine stands the player: facing down, still, its feet where a character's go. A badge saying so sits over its
     * head, and the whole mark is a group of its own over the markers. A leader whose sheet is still loading shows
     * nothing until the sheet lands, so the mark never flickers from a badge to a leader. A leader whose sheet turns out
     * missing, like a party with nobody in it, shows the badge alone, on the tile's middle. Any other map shows nothing,
     * and the mark follows the map shown when another replaces it. The badge keeps a size that can be read zoomed out,
     * as the markers do. The mark is the editor's own: no click picks it, nothing counts it among the events or their
     * markers, and it goes with the layer.
     */
    const ATLAS = new TextureSource({ width: 512, height: 512 });

    /**
     * The scale the badge draws at, at its own size: a marker's.
     */
    const OWN_SIZE = 40 / 112;

    /**
     * A normal sheet of eight characters, each frame 48 by 48.
     */
    const ACTOR_SHEET = { width: 576, height: 384 };

    /**
     * Where a new game starts in these tests: map 1, on 1, 2, led by the third character on the actors' sheet.
     */
    const START: PlayerStart = { mapId: 1, x: 1, y: 2, characterName: 'Actor1', characterIndex: 2 };

    /**
     * The same start with nobody in the party to lead it.
     */
    const NO_LEADER: PlayerStart = { ...START, characterName: '' };

    /**
     * Builds a character event, priority with characters.
     * @param {number} id The event id.
     * @param {number} x The column.
     * @param {number} y The row.
     * @param {string} characterName The sheet.
     * @returns {RmmzMapEvent} The event.
     */
    const characterEvent = (id: number, x: number, y: number, characterName: string): RmmzMapEvent =>
    {
      const event = createMapEvent(id, x, y);
      event.pages[0].image = { ...event.pages[0].image, characterName, characterIndex: 0, tileId: 0 };
      event.pages[0].priorityType = 1;
      return event;
    };

    /**
     * Builds an empty 4x4 map, holding the events given.
     * @param {string} key The map's document key, such as "map:1".
     * @param {RmmzMapEvent[]} events The events, ids 1 up in order.
     * @returns {MapDocument} The map.
     */
    const mapOf = (key: `map:${number}`, events: RmmzMapEvent[]): MapDocument =>
    {
      const json = buildMapJson();
      json.width = 4;
      json.height = 4;
      json.data = new Array<number>(4 * 4 * 6).fill(0);
      json.events = [ null, ...events ];
      return MapDocument.fromJson(key, json);
    };

    /**
     * Builds a layer showing a map, with a marker atlas, whose character sheets load on a later turn: the actors' sheet
     * and the people's, each a normal sheet, with every other sheet missing.
     * @param {RmmzMapEvent[]} events The map's events.
     * @param {Record<string, Promise<TextureImage | null>>} late Sheets that land only when the test lets them.
     * @returns {EventLayer} The layer.
     */
    const startLayer = (events: RmmzMapEvent[] = [], late: Record<string, Promise<TextureImage | null>> = {}): EventLayer =>
    {
      const characters: Record<string, object> = { Actor1: ACTOR_SHEET, People1: ACTOR_SHEET };
      const image = async (_folder: string, name: string) => late[name] ?? (characters[name] ?? null) as TextureImage | null;
      const sheets = [ null, null, null, null, null, new TextureSource({ width: 768, height: 768 }), null, null, null ];
      const layer = new EventLayer(() => undefined);
      layer.setContext({ document: mapOf('map:1', events), flags: [], sheets, images: { image }, tileSize: 48, markerAtlas: () => ATLAS });
      return layer;
    };

    /**
     * Waits a turn, for the sheets asked for to land.
     * @returns {Promise<void>} Settles on the next turn.
     */
    const nextTurn = (): Promise<void> => new Promise(resolve =>
    {
      setTimeout(resolve, 0);
    });

    /**
     * Reads the leader in the start's mark: where it stands, and the frame of the sheet its sprite is cut from.
     * @param {EventLayer} layer The layer.
     * @returns {number[][]} Its feet, then the frame's place and size.
     */
    const leaderOf = (layer: EventLayer): number[][] =>
    {
      const [ leader ] = layer.start.children;
      const { frame } = (leader.children[0] as Sprite).texture;
      return [ [ leader.x, leader.y ], [ frame.x, frame.y, frame.width, frame.height ] ];
    };

    /**
     * Reads the badge in the start's mark: where its foot stands, its size against a marker's, and what it says.
     * @param {EventLayer} layer The layer.
     * @returns {(number[] | number | string)[]} Its foot, its size, and its words.
     */
    const badgeOf = (layer: EventLayer): (number[] | number | string)[] =>
    {
      const badge = layer.start.children[layer.start.children.length - 1];
      const words = badge.children[1] as Text;
      return [ [ badge.x, badge.y ], Number((badge.scale.x / OWN_SIZE).toFixed(4)), words.text ];
    };

    it('stands the leader on the start tile as the engine stands the player, facing down and still, under the badge', async () =>
    {
      // Arrange: an event drawn from the actors' sheet, so the sheet has landed before the start is read.
      const layer = startLayer([ characterEvent(1, 3, 3, 'Actor1') ]);
      await nextTurn();

      // Act.
      layer.setPlayerStart(START);

      // Assert: feet 6 pixels above the foot of tile 1, 2; the third character's middle frame facing down; the badge 2
      // pixels over its head.
      expect([ layer.startMark, leaderOf(layer), badgeOf(layer) ])
        .toStrictEqual([ 'leader', [ [ 72, 138 ], [ 336, 0, 48, 48 ] ], [ [ 72, 88 ], 1, START_BADGE_TEXT ] ]);
    });

    it('shows nothing while the leader\'s sheet loads, then the leader once it lands', async () =>
    {
      // Arrange: no event draws from the actors' sheet, so the start is what asks for it.
      const layer = startLayer();
      layer.setPlayerStart(START);
      const whileLoading = [ layer.startMark, layer.start.children.length ];

      // Act.
      await nextTurn();

      // Assert.
      expect([ whileLoading, layer.startMark, leaderOf(layer)[0] ])
        .toStrictEqual([ [ 'none', 0 ], 'leader', [ 72, 138 ] ]);
    });

    it('shows the badge alone on the tile\'s middle once the leader\'s sheet turns out missing', async () =>
    {
      // Arrange: a leader drawn from a sheet the project does not have.
      const layer = startLayer();
      layer.setPlayerStart({ ...START, characterName: 'Missing' });

      // Act.
      await nextTurn();

      // Assert.
      expect([ layer.startMark, layer.start.children.length, badgeOf(layer)[0] ])
        .toStrictEqual([ 'badge', 1, [ 72, 120 ] ]);
    });

    it('shows the badge alone on the tile\'s middle at once for a party with nobody to lead it', () =>
    {
      // Arrange.
      const layer = startLayer();

      // Act.
      layer.setPlayerStart(NO_LEADER);

      // Assert.
      expect([ layer.startMark, layer.start.children.length, badgeOf(layer) ])
        .toStrictEqual([ 'badge', 1, [ [ 72, 120 ], 1, START_BADGE_TEXT ] ]);
    });

    it('shows nothing on a map the game does not start on, even on the same tile', () =>
    {
      // Arrange: the layer shows map 1, and nothing is marked before a start is read.
      const layer = startLayer();
      const before = layer.startMark;

      // Act: a start on map 2, on the same tile.
      layer.setPlayerStart({ ...NO_LEADER, mapId: 2 });

      // Assert.
      expect([ before, layer.startMark, layer.start.children.length ])
        .toStrictEqual([ 'none', 'none', 0 ]);
    });

    it('marks the start once the map it starts on is shown, and lets the mark go when another map replaces it', () =>
    {
      // Arrange: a start read before the layer shows any map.
      const layer = new EventLayer(() => undefined);
      layer.setPlayerStart(NO_LEADER);
      const beforeAnyMap = layer.startMark;
      const shown: string[] = [];

      // Act: map 1, where the game starts, then map 2.
      layer.setContext({ document: mapOf('map:1', []), flags: [], sheets: [], images: null, tileSize: 48 });
      shown.push(layer.startMark);
      layer.setContext({ document: mapOf('map:2', []), flags: [], sheets: [], images: null, tileSize: 48 });
      shown.push(layer.startMark);

      // Assert.
      expect([ beforeAnyMap, shown, layer.start.children.length ])
        .toStrictEqual([ 'none', [ 'badge', 'none' ], 0 ]);
    });

    it('keeps the badge readable zoomed out, as the markers are, built after the zoom or before it', () =>
    {
      // Arrange: zoomed to a quarter of the game's scale before any start is marked.
      const layer = startLayer();
      layer.setZoom(0.25);

      // Act: the start marked, then zoomed back to the game's own scale.
      layer.setPlayerStart(NO_LEADER);
      const [ , builtZoomedOut ] = badgeOf(layer);
      layer.setZoom(1);
      const [ , atOwnScale ] = badgeOf(layer);

      // Assert: twice its size at a quarter, its own size at the game's scale.
      expect([ builtZoomedOut, atOwnScale ])
        .toStrictEqual([ 2, 1 ]);
    });

    it('asks for a frame whenever the start is handed over', () =>
    {
      // Arrange: a layer counting what it asks for once it shows its map.
      let asked = 0;
      const layer = new EventLayer(() =>
      {
        asked += 1;
      });
      layer.setContext({ document: mapOf('map:1', []), flags: [], sheets: [], images: null, tileSize: 48 });
      const before = asked;

      // Act.
      layer.setPlayerStart(NO_LEADER);

      // Assert.
      expect(asked - before)
        .toBe(1);
    });

    it('picks nothing by the start\'s mark, and counts it among neither the events nor their markers', async () =>
    {
      // Arrange: the leader standing on 1, 2 of a map with no events.
      const layer = startLayer();
      layer.setPlayerStart(START);
      await nextTurn();

      // Act: the start tile's middle, and the badge over the leader's head.
      const picked = [ layer.eventAt(72, 120, 1), layer.eventAt(72, 80, 1) ];

      // Assert: the leader is drawn, yet nothing is picked or counted.
      expect([ layer.startMark, picked, layer.markerCount, layer.spriteCount ])
        .toStrictEqual([ 'leader', [ null, null ], 0, 0 ]);
    });

    it('keeps the leader as drawn when another event\'s sheet lands', async () =>
    {
      // Arrange: the leader drawn from the landed actors' sheet, while an event's people sheet is still on its way.
      let land: (image: TextureImage | null) => void = () => undefined;
      const people = new Promise<TextureImage | null>(resolve =>
      {
        land = resolve;
      });
      const layer = startLayer([ characterEvent(1, 3, 3, 'Actor1'), characterEvent(2, 0, 0, 'People1') ], { People1: people });
      await nextTurn();
      layer.setPlayerStart(START);
      const [ leader ] = layer.start.children;

      // Act.
      land(ACTOR_SHEET as TextureImage);
      await nextTurn();

      // Assert: the people's event is drawn now, and the leader is the very one drawn before.
      expect([ layer.spriteCount, layer.start.children[0] === leader, leader.destroyed ])
        .toStrictEqual([ 2, true, false ]);
    });

    it('lets go of the start\'s mark with the layer', () =>
    {
      // Arrange: the badge marking the start.
      const layer = startLayer();
      layer.setPlayerStart(NO_LEADER);

      // Act.
      layer.destroy();

      // Assert.
      expect([ layer.start.destroyed, layer.startMark ])
        .toStrictEqual([ true, 'none' ]);
    });
  });
});
