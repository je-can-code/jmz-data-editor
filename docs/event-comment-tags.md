# The four event comment tags (planned 2026-11-18, not built)

`docs/coverage-tally.md` found four tags Chef Adventure leans on in event page comments that no control in the map
editor writes. They join the boss pass in #30 (`feat/boss-pass`). The play button is a separate piece of work, since it
carries the bundling of the data editor, the map editor and the game's runtime into one unit.

Everything below was read from the plugins, the reference and the game's data on 2026-11-18. The semantics come from
`rmmz-plugins/docs/notetag-reference.md`; re-read each entry before building, since the plugins keep moving.

## 1. `<enemyIds:[ENEMY_IDS]>` (J-ABS, 3,172 uses)

- **What it does:** gives an enemy spot a pool of enemies it may turn out to be, rolled by each enemy's
  `<enemy-weight>`. Landing on the spot's own `<enemyId>` keeps the page as authored; landing on another swaps in that
  enemy's whole page from the enemy map (sprite, speed, comments, its own default level). The page's conditions stay
  the spot's. The spot's own id is in the pool only when listed. Every named id needs an event on the enemy map.
- **How the game uses it:** pools of 2 to 5, always beside the spot's own `<enemyId>`.
- **Where:** the battler brush, `app/src/mapEditor/modules/jabs/`: `BattlerPanel.tsx` (rows; `EnemyField` is the
  single-enemy picker to sit beside), `battlerEdits.ts` (row types and the lines they write), `battlerReading.ts`
  (`JABS_PATTERNS`), `battlerFields.ts` (a blueprint copy's fields).
- **Control:** a pool row: pick several enemies, with the same mixed-value handling the other rows use when several
  events are selected.

## 2. `<respawn:[METHOD, PARAM]>`, with `<noRespawn>` and `<respawnAnimation:ANIMATION_ID>` (J-ABS, J-ABS-Time)

- **What it does:** schedules a defeated battler's return. Resolution is world default (a J-ABS plugin parameter,
  shipped as `seconds`, 120) < the enemy's note < the event's comment. `<noRespawn>` outranks any `<respawn>`.
  `<respawnAnimation>` plays as the battler returns (and, under J-Motion-ABS, as a page brings it on or takes it off).
- **Methods:** `seconds` (J-ABS, whole seconds of playtime); from J-ABS-Time: `game-minutes`, `next-time` (HMM or
  HHMM), `next-time-of-day` (`moontide`, `dawn`, `morning`, `afternoon`, `evening`, `night`), `next-day-of-week`,
  `next-month` (1 to 12), `next-season` (`spring`, `summer`, `autumn`, `winter`).
- **How the game uses it:** 1,607 `<respawn>` lines, 1,601 of them `seconds`; each calendar method once;
  `<noRespawn>` and `<respawnAnimation>` once each.
- **Where:** the battler brush, the same files as above.
- **Control:** a Respawn row: the method (the calendar methods offered only while J-ABS-Time is on), a value input
  shaped by the method, a never-returns switch for `<noRespawn>`, and an animation picker for `<respawnAnimation>`.
  When the event says nothing, show what it inherits from the enemy's note or the world default.

## 3. J-Escribe `<text:EVENT_TEXT>` / `<icon:ICON_INDEX>`, with `<proximityText:DISTANCE>` / `<proximityIcon:DISTANCE>`

- **What it does:** floats text and an icon above an event. `<text>` may repeat; each one is its own line, top to
  bottom, and the icon rides above the whole block. The proximity tags gate each half by tile radius (`0` means
  standing on the event); with neither, the text and icon always show while the event does.
- **How the game uses it:** 1,426 `<text>`/`<icon>` lines (one text line per page, 1,121 pages; an icon on 305) and
  436 proximity lines (`<proximityText>` 229, `<proximityIcon>` 207).
- **Where:** no module reads or writes these yet. A new `escribe` module beside the others in
  `app/src/mapEditor/modules/`, switched on by J-Escribe in `js/plugins.js` the way each module is
  (`core/modules/PluginModule.ts`, `PluginModuleRegistry.ts`).
- **Control:** a panel for any event: text lines (add, remove, reorder), an icon picker (the data editor's
  `presentation/components/icons/IconIndexField.tsx` is the one to reuse or mirror), and the two proximity ranges, blank
  meaning always visible.

## 4. `<light:[TILES, COLOR?, INTENSITY?, EFFECT?]>` (J-Lighting, 907 uses)

- **Already there:** a click on a light opens the lighting module's quick panel (`modules/lighting/lightingModule.ts`,
  `lightPanel.ts`), which rewrites the reach, colour, intensity and effect of the lights on the event's first lit page
  in place (`lightTagWriter.ts`: `withRadius`, `withColor`, `withIntensity`, `withEffect`).
- **Missing:** adding a light to an event or a page that has none (seeded from `light.color` and `light.intensity`
  in `data/config.lighting.json`), removing one, and reaching a light on a later page.
- **How the game uses it:** every light names a colour; reach, colour, intensity and `flicker` is the common shape
  (604), then `pulse` (111), colour with `flicker` alone (105), colour alone (79).

## Decided

- `<noRespawn>` and `<respawnAnimation>` are part of the respawn work, beside `<respawn>` (Jeremy, 2026-11-18).

## Decisions still open

- Whether the Escribe panel takes the proximity tags too (proposed: yes, they only mean anything beside text or an
  icon), and whether the map draws the text and icon over events the way the game does.
- Whether the lighting module gains a palette entry that places a new light event.
- Whether the pool picker shows each enemy's `<enemy-weight>`.
