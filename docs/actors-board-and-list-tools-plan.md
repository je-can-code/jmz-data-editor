# The Actors board, and one set of list tools: plan

Written 2026-12-06. Two pieces of work, and the first is what the second is built on:

1. **One set of list tools** (section 1). Every primary list in the editor adds, clones, deletes, copies, pastes and
   clears rows the same way: the same buttons under the list, the same right-click menu, the same keys. Today the lists
   use half a dozen different arrangements, and the database tables cannot add or delete a row at all.
2. **The Actors board** (section 2). The editor already loads and saves `Actors.json` and feeds actor pickers, but has
   no board for it. This adds one, so Jeremy can build actors himself: Yelena now, Cecily next.

Yelena is already row 3 of Chef Adventure's `Actors.json`, added by hand on 2026-12-06 (committed on
`polish/deluge-valley`, `9728fa8f`). So the
Actors board needs only the numbered half of the list tools to edit her. Add matters from Cecily on.

Section 0 is what Jeremy has decided. Then come the facts, the two parts, tests (3), packages and order (4),
acceptance (5), Jeremy's open decisions with a default for each (6), and what this plan leaves alone (7).

Conventions in this doc:

- **(verified: file:line)** means read in the source on 2026-12-06. Paths are relative to `app/src/` unless they say
  otherwise.
- **(unverified)** means reasoned or remembered, and has to be confirmed before relying on it.
- **(read, not run)** marks a bug found by reading code. Nobody has reproduced it.
- Follow the repo's `CLAUDE.md` for style, tests and git. Nothing here repeats it.
- **Not part of this work:** `docs/event-comment-tags.md`, which another thread left untracked.

---

## 0. Decided with Jeremy (2026-12-06)

- **What the board covers** (12:42, "all of what you listed is awesome"): name, nickname, class, starting and max
  level, profile, face through the face gallery, walking sprite, battler, starting equipment, traits, and controls for
  the tags Jerald and Rupert carry (`defaultAi`, `baseSlots`, `hrgBuffPlus`/`mrgBuffPlus`/`trgBuffPlus`, `passive`,
  `sight`, `pursuit`), plus row copy and paste.
- **"All actors are treated the same."** No actor gets special handling, Yelena included.
- **A "no switching to this actor" toggle**, which is J-ABS's `<noSwitch>`, and a **Note sub-tab** like the other
  boards have.
- **Levels** (14:04): "just read the setting from J-LevelMaster's config", leave max level greyed out, and show
  starting level, default max level and true max level, with a button over to the Level config. No plugin change.
  The starting level stays the one box you type in, since it is the only level number each actor owns.
- **Rows** (14:13): "we need to be able to add/remove rows", with buttons ("more intuitive") rather than MZ's
  Change Maximum box.
- **Architecture** (14:36): "an abstract set of hooks that the consumer CAN override, virtual if you will". The
  actions themselves stay sealed: a list may add to the menu but never change what Remove means. (Pitched, unopposed.)
- **Consistency** (14:36): "we really should get all these lists on the same fucking page", and "all lists get
  buttons".
- **Scope** (15:30): "all the primary lists that drive basically each main tab". The lists inside an entry stay as
  they are. The lists that drive a tab inside a board count too: Crafting's Categories, Ingredient Types and
  Professions; Proficiency's Knowledge and Exchanges; and Quests' Categories and Tags. (Pitched with "shout if you'd
  rather leave them out"; he didn't.)
- **Del clears, Delete deletes** (15:30): the Del key "should replace the row with an empty/default/new entry, like
  clear", and right-click Delete means "delete out of existence", which "still wouldn't purge it" from RMMZ database
  lists. So on a database list, Delete works only on rows at the end. In the middle it is greyed out with a note to
  use Clear, rather than quietly clearing. On a keyed list, Clear keeps the row's key. (Pitched, unopposed.)
- **After the first draft** (16:23):
  - The not-yet-seen lists: "rope em in". SDP Subgroups, SDP Families and Food Groups join this branch. Bosses
    stays its own small PR, as pitched, because the J-ABS-Boss thread works on that tab next.
  - "One" PR.
  - The `$` crop gets fixed here. The map editor's event editor "needs love, and if that is affected by this (they
    both [can] use characterset pickers...), then rope it in. Otherwise, we can do a second pass." Its page graphic
    picker is affected, since it shares the drawing code and the character parts this plan changes, so it is in
    (2.3, A8). The rest of its love is the second pass (section 7).
  - Moving rows: he asked whether Move means drag and drop. As drafted it means buttons. Drag is D17.
  - Equip types: "the classes have 'unslotted skills' that are the passives that grant their allowances to equip
    various weapon and armor types out of the gate. The native editor doesn't respect it", so an event at the start of
    the game equips Jerald and Rupert.

---

## Facts this plan rests on

### Rows and saving

| Fact | Source |
|---|---|
| Loading drops the `null` at row 0 and saving puts it back. No row's position is ever stored, only the `id` each model carries | verified: `presentation/context/resources/factories/context.factory.tsx:76-79,104-105` |
| In all eight of Chef Adventure's database tables, every row's `id` equals its position: Actors 3, Classes 24, Skills 2612, Items 1200, Weapons 180, Armors 550, States 2092, Enemies 603 | verified 2026-12-06 by a script over `ca/chef-adventure/data` |
| MZ: "the number appearing at the front of each entry ... is its Data ID", and lowering Change Maximum deletes every row past the new limit | verified: the MZ manual, `help-en/01_08.html` |
| The server saves a database table with `json.MarshalIndent`: every field on its own line, in the Go model's field order, with every `<` written as a Unicode escape. The writer that keeps MZ's layout and reproduces an unchanged file byte for byte (`SaveInMzLayout`) serves only the map editor's documents | verified: `server/cmd/api/main.go:195`, `server/internal/api/handler.go:44-58`, `server/internal/store/repository.go:47-50`, `server/internal/store/json.go:74-81`; `SaveInMzLayout`'s only caller is `server/internal/api/documents.go:406` |
| So a table's first save from the editor rewrites its whole file in that layout, with the same data. States.json and Enemies.json are already in it (3,355 and 16,306 escapes); Actors.json, Classes.json and Skills.json are still in MZ's compact layout | verified 2026-12-06 on `ca/chef-adventure/data` |
| Save lights only after an edit. Edits are counted, not compared, so looking at rows never lights it | verified: `presentation/hooks/useFileBackedState.ts:66-67,132`; `ClassesBoard.tsx:134-136` |
| The server decodes strictly. An actor row has exactly 15 fields: `id`, `name`, `note`, `battlerName`, `traits`, `characterIndex`, `characterName`, `classId`, `equips`, `faceIndex`, `faceName`, `initialLevel`, `maxLevel`, `nickname`, `profile` | verified: `server/internal/models/db/rpg_actor.go`, `server/internal/models/base.go:3-19` |
| MZ's own blank actor row: `{"id":N,"battlerName":"","characterIndex":0,"characterName":"","classId":1,"equips":[0,0,0,0,0],"faceIndex":0,"faceName":"","traits":[],"initialLevel":1,"maxLevel":99,"name":"","nickname":"","note":"","profile":""}`. Same 15 keys. It is the only blank actor row on disk; no second project has one | verified: rows 2-4 of `RPG Maker MZ/dlc/Essentials Set Z/tilesets/MZEZ_Tiles_ExampleProject/data/Actors.json` |
| No project on disk has a blank class row, so `BLANK_CLASS_ROW` stays the documented guess | verified: search 2026-12-06; `services/rows/RowClear.ts:18-23` |

### The row tools today

| Fact | Source |
|---|---|
| `useRowClipboard` gives the seven database boards Shift-click runs, Copy, Paste and Clear from a right-click menu, Ctrl+C, Ctrl+V, and Del for Clear | verified: `presentation/hooks/useRowClipboard.ts:196-214,453-462,508-521` |
| A paste overwrites rows and keeps each row's own id, never grows the list, and refuses rows copied from another table | verified: `services/rows/RowClipboard.ts:61-70,131-203` |
| Clear resets rows to the table's blank row and keeps each row's id | verified: `services/rows/RowClear.ts:182-223` |
| The row tools have 1,849 lines of tests: `RowClear` 140, `RowClipboard` 503, `RowSelector` 355, `useRowClipboard` 851 | verified: `test/services/rows/*`, `test/presentation/hooks/useRowClipboard.test.ts` |
| The row tools bind every row to `{ id: number }` and write `id` back on paste and clear. The Shift-click run is the hook's private state, and the hook can only select through `onSelectIndex`, which drops any run whose last row it leaves | verified: `useRowClipboard.ts:215,233,244-251`; `services/rows/RowClipboard.ts:13-15,179-203`; `RowClear.ts:198-223`; `RowSelector.ts:47-69` |
| A refused paste names the two tables by stripping `.json` off their file names | verified: `useRowClipboard.ts:144-147,183-188` |
| Skills reads its rows through `skillsWithPendingEditApplied`, which settles an edit it holds back for 300 ms by row index, so a copy or paste never races it | verified: `SkillsBoard.tsx:269-301,1898-1906` |
| `useUrlSelection` re-selects the address bar's row whenever the list's length changes | verified: `presentation/hooks/useUrlSelection.ts:38-45` |
| On an empty list, the select handlers of Crafting and Quests do nothing, so their copy keeps the last row. Proficiency clears its copy | verified: `CraftingBoard.tsx:294-313`, `QuestBoard.tsx:186-198`; `ProficiencyBoard.tsx:160-167` |
| Skills' and States' arrow keys wrap from the first row to the last, and back | verified: `SkillsBoard.tsx:885-912`, `StatesBoard.tsx:2934-2945` |
| `VirtualizedSidebarList` draws the list, its search box and the right-click menu, and takes the row tools as `rowClipboard` | verified: `presentation/components/board/VirtualizedSidebarList.tsx:112-115,431-537` |
| Enemies draws its own list: rows coloured by family every 50 rows, names styled by a leading `!`, `@` or `*`, 30 px rows, its own search, and the same arrows | verified: `presentation/boards/enemies/EnemiesBoard.tsx:511-620,760-808` |
| The arrow keys move the selection only on Enemies, Skills and States | verified: `EnemiesBoard.tsx:385-400`, `skills/SkillsBoard.tsx:900`, `states/StatesBoard.tsx:2934` |
| Global search links rows as `/actors?actorId=N`, `/classes?classId=N`, `itemId`, `weaponId`, `armorId`, `recipeKey` and `conditionalKey`, but no board reads those. Only `enemyId`, `skillId`, `stateId`, `questKey`, `sdpKey`, `pageKey`, `layerKey`, `lineKey` and `teamId` are read | verified: `presentation/hooks/useGlobalSearch.ts:76-200`; `useUrlSelection` calls in each board |
| The rail carries the address bar's query from board to board | verified: `presentation/shell/app.layout.tsx:62-65` |

### Keyed lists today

| Fact | Source |
|---|---|
| Seven boards keep their own copy of the selected row rather than reading it from the list: Quests (quest, category, tag), SDP (panel), Crafting (recipe, category), Proficiency (conditional), and the database boards Enemies, Skills and States | verified: `QuestBoard.tsx:101,111,115`, `SdpBoard.tsx:231`, `CraftingBoard.tsx:217,226`, `ProficiencyBoard.tsx:99`, `EnemiesBoard.tsx:77`, `SkillsBoard.tsx:195`, `StatesBoard.tsx:391` |
| Enemies, Skills and States re-read their copy whenever the list changes. Quests, SDP, Crafting and Proficiency only fill theirs when it is empty, so a paste or clear under them would be written back over by the next field edit | verified: `EnemiesBoard.tsx:150-180`, `SkillsBoard.tsx:615-646`, `StatesBoard.tsx:2680-2704`; `QuestBoard.tsx:495-500`, `SdpBoard.tsx:262-270`, `ProficiencyBoard.tsx:152-158` |
| The keyed contexts' list setters take a whole list and write `{ ...config, list }` from the provider's own render. The underlying `setConfig` takes an updater | verified: `quests.context.tsx:30-41`, `crafting.context.tsx:35-47`, `proficiency.context.tsx:44-60`, `sdps.context.tsx:141-153`; `hooks/useFileBackedState.ts:37` |
| Omni and Tag Lines already mint unused keys: the plain key, else that key followed by 2, 3, ... (`newType`, `newType2`) | verified: `core/domain/valueObjects/omni-config.ts:33,78-99`, `notetag-lines-config.ts:28,66-86` |
| Food group keys are letters only, read lowercased, because the plugin's tag takes letters only | verified: `services/parsers/FoodTypeParser.ts` (`#line`), `jabs/JabsFoodTypesTab.tsx:113-122` |
| An SDP panel whose key ends in `___` is a section header in the list | verified: `SdpBoard.tsx:936` |
| JABS teams are numbered by an `id` field (highest plus one), not by position | verified: `jabs/JabsTeamsTab.tsx:137-150` |
| Difficulty's list has no add, clone or delete at all | verified: the whole of `difficulty/DifficultyBoard.tsx` |
| Two lists guard their delete. Quest Categories refuses to delete the last category, and both Categories and Tags warn how many quests use the one going. SDP Subgroups' clone renames the copy "Name (copy)" | verified: `QuestBoard.tsx:384-401,450-462`; `sdp/SdpSubgroupsSection.tsx:92-108` |
| `KeyTextField` takes only a value, a change handler and `disabled`. Ingredient Types, Professions, Knowledge, Exchanges, Food Groups, Difficulty and JABS Teams don't use it | verified: `components/core/KeyTextField.tsx:5-41`; its importers |

### The game

| Fact | Source |
|---|---|
| J-LevelMaster uses the database max level only when it is under 99; at 99 or more it uses `defaultBeyondMaxLevel`. Max level boosts add on top, capped at `trueMaxLevel`. Chef Adventure: 255 and 1000 | verified: `rmmz-plugins/src/plugins/level/core/objects/Game_Actor.js:59-81,107-114`; `ca/chef-adventure/data/config.level.json` |
| The engine sets the starting level as written. J-LevelMaster's `initExp` seeds that level's exp, and nothing at setup clamps it to the max (`changeExp` runs only on exp changes), so Yelena starts at 100 | verified: `ca/chef-adventure/js/rmmz_objects.js:4071-4085`; `Game_Actor.js:221-288` |
| Starting equipment: `equips[j]` lands in slot `j`, then the engine drops anything the actor cannot equip or whose equip type does not match the slot. The slots are equip types 1 to n-1, and the second slot becomes a weapon slot under Dual Wield | verified: `rmmz_objects.js:4213-4238,4313-4325` |
| "Can equip" is the Equip Weapon (51) and Equip Armor (52) traits across every trait source, minus Seal Equip (54). The sources are states (passives included), the actor, the current class and the gear being worn. No plugin overrides the check | verified: `rmmz_objects.js:3260-3284`; `rmmz-plugins/src/plugins/_base/core/objects/Game_Actor.js:437-465`; no override found in `rmmz-plugins/src/plugins` or `ca/chef-adventure/js/plugins` |
| The duo's equip types come from their classes' unslotted skills, whose passive states grant them. Class 1's `<unslottedSkills:[911,920,923]>` (Equip Glaive, Equip Gauntlet, Equip Mail) grant weapon type 11 and armor types 3 and 6, exactly Jerald's kit. Class 13's `[915,922,919]` (Equip Tome, Equip Cloth, Equip Relic) grant weapon type 15 and armor types 5 and 2, exactly Rupert's. Each class hands its three skills over through Add Skill traits (code 43), and `<unslottedSkills>` exempts them from needing a slot. Measured against the actor's and class's own Equip traits alone, none of the duo's starting gear passes | verified 2026-12-06 by a script over `Classes.json`, `Skills.json`, `States.json`, `Weapons.json` and `Armors.json`; `rmmz-plugins/src/plugins/passive/ext/sks/objects/Game_Actor.js` (passives from learned skills that are unslotted, forced unslotted or slotted); Jeremy, 16:23 |
| MZ's own Initial Equipment list offers only what the class's traits allow, so it can't offer the duo's gear, and Chef Adventure equips them with an event at the start of the game | Jeremy, 16:23; MZ manual `help-en/01_08_01.html`: "Selectable equipment is limited to what their class is able to equip." |
| Chef Adventure adds a second Accessory slot to every actor, at the end | verified: `rmmz-plugins/src/plugins/__ca-mods/core/objects/Game_Actor.js:6-18` |
| System's equip types in Chef Adventure: Weapon, Offhand, Body, Feet, Accessory | verified: `ca/chef-adventure/data/System.json`; read in the editor through `services/SystemService.ts:47-79` |
| `<sight>` and `<pursuit>`: the class's tag wins over the actor's | verified: `rmmz-plugins/src/plugins/abs/core/objects/Game_Actor.js:806-831,837-880` |
| `<defaultAi:PRESET>`: class, then actor, then `generalist`. The pattern allows no space after the colon | verified: `abs/ext/allyai/objects/Game_Actor.js:100-130`, `abs/ext/allyai/_metadata/initialization.js:68-69` |
| The ten presets and their three axes (risk, support, spacing) | verified: `rmmz-plugins/docs/plugins/abs/ext/allyai/overview.md:38-53` |
| `<baseSlots:[FORMULA]>`: the actor's and the class's formulas are added together; with neither, the plugin's default | verified: `rmmz-plugins/src/plugins/sks/core/objects/Game_Actor.js:141-160`, `_base/core/managers/RPGManager.js:1022-1062` |
| `<noSwitch>` is a bare flag read from every note the actor carries | verified: `abs/core/_metadata/initialization.js:1967`; `abs/core/objects/Game_Actor.js` (`switchLocked`) |
| No class in Chef Adventure carries any of the actor tags above | verified 2026-12-06 by a script over `Classes.json` |

### What the Actors board reuses

| Fact | Source |
|---|---|
| `useActors()` exists and `ActorsProvider` is mounted app-wide | verified: `presentation/context/resources/actors.context.tsx`, `presentation/shell/app.providers.tsx:11,64` |
| `LevelProvider` is app-wide, the Classes board's stat graphs already read `trueMaxLevel` from it, and the Level board's first card, "Level Ceiling", holds exactly the two values | verified: `app.providers.tsx:55`; `components/classParams/ClassParamsGrowthEditor.tsx:52,86`; `boards/level/LevelConfigBoard.tsx:113-122` |
| `FacePicker` needs an environment whose `api` can `imageUrl` and `listImages`; without one it falls back to typed fields | verified: `mapEditor/views/commandEditors/FacePicker.tsx:199-249`, `editorEnvironment.tsx:26-57,137-143` |
| The data editor already imports from `@mapEditor`, and the map editor builds its API from an API base and a client id | verified: `presentation/hooks/useFileBackedState.ts:2`; `mapEditor/core/api/MapEditorApi.ts:546-563`; `mapEditor/services/MapEditorServices.ts:353-355`; `constants/jmzHttpApiBase.ts` |
| The character picker's parts (`CharacterCell`, `CharacterSheetGrid`, `useCharacterSheetNames`, `useCharacterSheetImage`) are not exported. `FilePicker` picks from any image folder, `sv_actors` included | verified: `mapEditor/views/eventPage/GraphicPicker.tsx:62-206,421`; `mapEditor/views/files/FilePicker.tsx:10-35,209-265`; `MapEditorApi.ts:15-39` |
| The picker's preview scales a frame by `size / 48` whatever its size, while `eventFrame` cuts a `$` sheet's frame at a third of its width and a quarter of its height. `$chara_je.png` and `$chara_rp.png` are 192x256, so 64 px frames, and the preview crops about a quarter off their right and bottom (read, not run) | verified: `mapEditor/render/characterCanvas.ts:23-45`, `mapEditor/render/engine/characterFrames.ts:74-108`; image sizes read 2026-12-06 |
| The map view draws characters through `EventLayer`, a different path, so whether the open 2026-10-10 bug ("`$` graphics draw only a portion") shares this cause is unknown | verified: `mapEditor/render/scene/EventLayer.ts:631,874` |
| `MessagePreview` draws text codes the way the message window does, and shows database codes as chips ("Actor 1") | verified: `mapEditor/views/commandEditors/MessagePreview.tsx:200-291` |
| Parsers already written: `JabsDataParser.readBattlerData`/`writeBattlerData` (sight, pursuit and four enemy-only values), `PassiveGrantParser`, `NaturalGrowthQuadrantsParser`, `GrowthParser.evaluateFormula` (evaluates with `a = { level }`) | verified: `services/parsers/JabsDataParser.ts:219-332`, `PassiveGrantParser.ts:21-62`, `NaturalGrowthQuadrantsParser.ts:75-100`, `GrowthParser.ts:66-91` |
| The Skills board's passive state pickers are written inline, not as a component. The skill model keeps the ids as fields and rewrites the tags from them when it saves | verified: `boards/skills/SkillsBoard.tsx:137-168,465-515,1726-1752,2745-2800`; `core/domain/entities/RPG_SkillDomainModel.ts:207-213,348-349,450` |
| `FacePicker`'s face drawer, `Face`, is private to its file | verified: `FacePicker.tsx:34,251` |
| `drawCharacterFrame` has a pinned test: a 12x24 frame drawn at size 96 lands 24x48 at (10, 20), scaled from the 48 px tile and anchored top-left. A third caller draws through it: the transfer-pair door thumbnails | verified: `test/mapEditor/render/characterCanvas.test.ts:18-37`; `mapEditor/views/transferPairs/PairChoiceFields.tsx:74` |
| `TraitEditor` takes `selectedTraits` and `updateEnemyTraits` | verified: `presentation/components/traits/TraitEditor.tsx:110-113` |
| The Classes board keeps its steal values as fields and rewrites the tags from them on save, so a steal tag typed in the Note tab is put back on save (read, not run) | verified: `core/domain/entities/RPG_ClassDomainModel.ts:56-84`, `services/parsers/StealParser.ts:49-75`, `ClassesBoard.tsx:325-337` |

---

## 1. One set of list tools

### 1.1 Two kinds of list

- **Numbered.** The eight RMMZ database tables: Actors, Classes, Skills, Items, Weapons, Armors, States, Enemies. A
  row's `id` is its position, and events, troops, drops and notes like `<passive:[250]>` point at rows by that
  number. A row can only ever be added or deleted at the end.
- **Keyed.** Jeremy's config lists. A row carries a key, either a string or JABS Teams' numeric `id`. Everything
  points at the key, so the order is only order, and a row can be added or deleted anywhere.

### 1.2 The actions

| Action | Where | Numbered list | Keyed list |
|---|---|---|---|
| **Add** | bar, menu | a blank row at the end, numbered next, selected | a new row below the selection (or the first row of an empty list), under a key nothing else uses, selected |
| **Clone** | bar, menu | copies of the selected rows at the end, numbered next | copies right below the selection, each under a new key |
| **Delete** | bar, menu | only when the selection reaches the last row; otherwise greyed, with the reason as its tooltip | the selected rows, wherever they are |
| **Clear** | Del, menu | the table's blank row, keeping each row's number (as today) | the list's blank row, keeping each row's key |
| **Copy** | Ctrl+C, menu | as today | the same, marked with the list it came from |
| **Paste** | Ctrl+V, menu | as today: overwrites, keeps the numbers, never grows the list | the same: overwrites, keeps the keys, never grows the list (D5) |
| **Move up, Move down** | bar, menu | not offered | moves the selected rows one step (D2) |
| **Select** | click, Shift-click, arrows | as today, plus the arrow keys (D3) | the same |

- **Every action works on the whole selection**: a Shift-click run, or the single row the board shows.
- **What gets selected afterwards:**
  - After Add or Clone, the first new row.
  - After Delete, the row that now sits where the first deleted row was, or the new last row, alone: never a leftover
    run. An emptied list selects nothing, which the tools tell the board as `onSelectIndex(-1)`, and the board shows
    its empty state.
  - After a move, the moved rows, still selected as a run.
  - After Paste or Clear, the selection stays put.
- **The arrow keys** (D3) move to the next or previous row and wrap at either end, as Skills and States do today. Shift
  plus an arrow does nothing new.
- **What is disabled:**
  - On an empty list, everything except Add.
  - Paste with nothing selected, as today.
  - Delete on a numbered list unless the selection ends on its last row. Tooltip: "Only the last rows can be deleted,
    since everything else in the game points at rows by their number. Clear empties this one instead."
- **No new shortcuts.** Add, Clone and Delete have none, so nothing deletes a row by accident from the keyboard. Del
  stays Clear.

### 1.3 Keys

- **One rule for a new key:** the seed when nothing in the list uses it, otherwise the seed followed by 2, then 3, and
  so on (`newQuest`, `newQuest2`). That is exactly what Omni and Tag Lines do today, so both delegate to the shared
  rule without changing their behaviour or their tests.
- **A clone's seed** is the original key plus `_copy` (`slime_copy`, then `slime_copy2`). That is what SDP Subgroups
  already does, `SdpSubgroupsSection.tsx:101`.
- **Paste and Clear never mint a key.** The row pasted onto, or cleared, keeps its own.
- **Three lists mint keys their own way.** This is the "virtual" part, through the keyed identity's `mintKey` and
  its optional `cloneSeed` (1.4):
  - Food Groups: letters only, so the suffix is letters too (`newgroup`, `newgroupb`, `newgroupc`), and a clone's seed
    is the key plus `copy` (`meatcopy`, then `meatcopyb`).
  - SDP header panels: a clone keeps the `___` ending, so `metals___` clones to `metals_copy___`.
  - JABS Teams: the highest `id` plus one, which is what `addTeam` already does.
- **D8:** `KeyTextField` gains a `takenKeys` prop and warns "Another entry already uses this key." when a hand-typed key
  repeats one in its list. It blocks nothing.
  - **Already on `KeyTextField`:** Quests, SDP panels, SDP Subgroups, SDP Families, Crafting recipes, Omni and Tag
    Lines.
  - **Typing keys into a plain field, so moving onto it:** Quest Categories and Tags (`QuestBoard.tsx:341,412`),
    Crafting Categories (`CraftingBoard.tsx:497,1067`), Proficiency conditionals (`ProficiencyBoard.tsx:502-506`),
    Ingredient Types, Professions, Knowledge, Exchanges, Food Groups, and JABS Teams' key
    (`JabsTeamsTab.tsx:289-293`; its numeric `id` stays as it is).
  - **Difficulty has no key field at all**, so a layer added there could never be renamed. It gains one in its
    Identity card.
  - **Five lists clean what is typed**, and keep doing it through a new optional `normalize` prop, each with today's
    exact expression. Ingredient Types and Knowledge remove `[^\w]` and lowercase (`IngredientTypesTab.tsx:191-193`,
    `KnowledgeTab.tsx:202-204`). Professions and Exchanges remove `[^\w-]` and lowercase (`ProfessionsTab.tsx:205-207`,
    `KnowledgeExchangesTab.tsx:237-239`). Food Groups removes `[^a-zA-Z]` and lowercases (`JabsFoodTypesTab.tsx:117-119`).
  - **A minted key always passes its list's `normalize` unchanged.** That is why those five lists' seeds are all
    lowercase (roster). A test mints a key, then a clone's key, for each of the five and runs both through `normalize`.
  - This lands in P5, with a test in `test/components/core/`.

### 1.4 How it is built

The existing split holds: services decide, a hook routes, components draw.

#### Services (`services/rows/`)

- **`RowIdentity.ts` (new).** How a list knows its rows:
  ```ts
  type RowKey = string | number;
  type RowIdentity<TRow extends object> =
    | { kind: 'numbered' }
    | {
        kind: 'keyed';
        keyOf: (row: TRow) => RowKey;
        withKey: (row: TRow, key: RowKey) => TRow;
        mintKey: (seed: RowKey, taken: ReadonlySet<RowKey>) => RowKey;
        cloneSeed?: (key: RowKey) => RowKey;
      };
  ```
  - It also holds `keep(identity, target, incoming)`, which is what Paste and Clear call. A numbered list writes
    `{ ...incoming, id: target.id }`. A keyed list writes `withKey(incoming, keyOf(target))`.
  - A numbered row is any object with a numeric `id`. A keyed row is any object at all; quests and SDP panels have no
    `id`.
  - `cloneSeed` defaults to `RowKeys.cloneSeed`.
- **`RowKeys.ts` (new).**
  - `unique(seed, taken)`: the rule in 1.3.
  - `uniqueLetters(seed, taken)`: Food Groups.
  - `nextNumber(taken)`: JABS Teams.
  - `cloneSeed(key)`.
  - `omni-config.ts` and `notetag-lines-config.ts` call `unique` instead of their own loops.
- **`RowStructure.ts` (new).** Pure planners for Add, Clone, Delete and Move. Each takes the identity, the rows, the
  selection and what it needs (a blank row, a way to copy one), and returns the new rows and the identity of the row
  to select. Delete has a `canDelete(identity, rowCount, selection)` guard. Every planner works on the list it is
  handed, never on a list a board drew earlier (the same reason `patchAt` gives, `services/utils/patchAt.ts`).
- **`RowClipboard.ts` and `RowClear.ts`.**
  - Each gains an optional identity, defaulting to numbered.
  - Their row bound loosens from `{ id: number }` to `object`. With the numbered default, a row still needs its `id`.
  - `table` widens from `DatabaseFilenames` to a list id string, such as `config.quest.json#quests`.
  - The clipboard format is unchanged, so copies between two editor windows keep working.
  - **Gate:** their existing tests pass untouched.

#### The hook: `useListRows` (new, `presentation/hooks/useListRows.ts`)

The one thing a board calls. It composes `useRowClipboard` for Copy, Paste, Clear, Shift-click runs and the menu's
position, and adds the structural actions, the bar, the merged menu, the arrow keys and the address bar on top.

**`useRowClipboard` gets exactly these four changes.** Each adds an option or loosens a bound, and nothing else in it
changes:

1. An optional `identity` option, defaulting to numbered, passed through to `RowClipboard` and `RowClear`.
2. `table` widened from `DatabaseFilenames` to a list id string. A new optional `listLabel` names the list in a
   refused paste ("Quests rows cannot be pasted into SDP panels."); without it, the label is the table's name minus
   `.json`, as today.
3. The row bound loosened from `{ id: number }` to `object`, as in the services.
4. Two members on its handle: `selection`, the resolved run (`RowSelector.resolve`) that Clone, Delete and Move act
   on, and `select(selection)`, which sets the run itself. The second is what keeps moved rows selected as a run, and
   what replaces a leftover run with the single row a Delete lands on.

**Gate:** its 851 lines of tests pass untouched. So:

- Its messages stay as they are ("Pasted 2 rows.", "Cleared 1 row."), and the new actions word theirs the same way
  ("Added 1 row.").
- `pasteRevision` stays on its handle.
- `RowClipboardMenu.tsx` stays, because its types are part of that handle.

| Option | Required ("abstract") or not ("virtual") | What it is |
|---|---|---|
| `listId` | required | the clipboard marker: the table's file name, or `<config file>#<list>` |
| `identity` | required | numbered, or keyed with its key functions (1.3) |
| `rows`, `edit(update)` | required | the list, and an updater-only writer. No board ever hands the tools a finished list |
| `getRows` | default: `() => rows` | the rows including any edit the board is holding back, read at the start of every action, structural ones included. Skills passes `skillsWithPendingEditApplied`, as it does today, so a held-back edit settles first and can't land on a row that moved or went away |
| `listLabel` | required for keyed lists; numbered lists default to the table name | what a refused paste calls the list ("Quests", "SDP panels") |
| `toRow`, `fromRow` | required | as today: a model to its disk shape and back (a plain object maps to itself) |
| `blankRow()` | required | the content of a brand-new row; the tools set its number or key |
| `selectedIndex`, `onSelectIndex`, `listWrapperRef`, `notify` | required | as today |
| `copyRow` | default: `fromRow(structuredClone(toRow(row)))` | Clone's deep copy, so a clone never shares an array with its source |
| `addSeed` | default `newEntry`; each list names its own (roster) | the seed for Add's key |
| `canMove` | default: keyed lists only (D2) | whether Move is offered |
| `urlParam` | default: none (D4) | the query name the selection lives under |
| `extraMenuItems` | default: none | a list's own extra menu items, such as SDP's "Clone from..." |
| `deleteCheck` | default: none | `(rows, indices) => { refuse?: string; warn?: string }`, run before a Delete. `refuse` stops it and shows the message; `warn` lets it go ahead and shows the message. Quest Categories refuses the last category and warns how many quests use the one going; Tags warns the same way (`QuestBoard.tsx:384-401,450-462`) |
| `prepareClone` | default: none | `(copy) => copy`, run on each copy before it is inserted. SDP Subgroups and Families name a copy "Name (copy)", as they do today (`SdpSubgroupsSection.tsx:99-103`, `SdpFamiliesSection.tsx:91-96`) |

**The handle**, `RowTools`, carries:

- what `useRowClipboard`'s handle carries
- `bar` and `menu` props for `RowToolsBar` and `RowToolsMenu`
- `rowRevision`
- `linkedIndex` and `scrollTarget` (the address bar, below)
- `insertCopies(rows, index)`

`insertCopies` is how an extra item adds rows: it inserts deep copies at `index` and mints their keys by 1.3, exactly
as Clone does. SDP's "Clone from..." dialog calls it on confirm, so it stops copying the source's key
(`SdpBoard.tsx:366-397` today). Its two variants, above and below, become one item that inserts below the selection,
as D2 has everything do.

- **Sealed.** A list supplies pieces, may add menu items, and may check a Delete (`deleteCheck`) or adjust a copy
  (`prepareClone`). It cannot replace Add, Clone, Delete, Clear, Copy, Paste or Move. What each list's handlers do
  today:
  - **only remove rows and pick a selection** (read in full): Crafting's recipes and categories, SDP panels, Quests,
    Tag Lines, Omni, Professions, Ingredient Types, Proficiency, Knowledge and Exchanges
  - **guard the delete**, kept through `deleteCheck`: Quest Categories and Quest Tags
  - **read only in part:** JABS Teams' delete, which filters the team out by `id` before writing
- **Selecting after an edit.**
  - The hook selects by identity once the edit has landed: it remembers the new row's number or key, then finds it in
    the list in an effect after the render that shows it. That way a board's own select handler, which reads the list
    it closes over, always sees the new list.
  - An emptied list gets `onSelectIndex(-1)`. Every board's select handler accepts -1 as "nothing selected", and a
    board that keeps a copy clears it, along with any mirrored fields. Crafting clears its recipe and the five
    states mirrored from it. Quests clears its quest and objectives. Proficiency already does this.
- **Ordering.** For a structural action, `rowRevision` changes only after `onSelectIndex` has run with the new row.
  The re-read effect of a board that keeps a copy is declared after the hook, so it runs later in the same commit;
  if `rowRevision` changed first, that effect would put the old row back. A hook test pins the order.
- **The address bar belongs to the hook**, when a list passes `urlParam`. It takes over everything boards get from
  `useUrlSelection` today:
  - **Reading.** On load, and whenever the query changes, it selects the row the param names. Global search (A6) and
    the map editor's row links (`presentation/hooks/useRowLinkHost.ts`) arrive this way.
  - **`linkedIndex`** on the handle: the row the address names, or -1. Boards that hold off picking their first row
    while a link names another keep doing so through it: Quests (`QuestBoard.tsx:495-500`), Enemies
    (`EnemiesBoard.tsx:162`), and SDP, which reads `sdpKey` straight from the query today (`SdpBoard.tsx:262-270`).
  - **Writing.** Every selection the hook makes or sees writes the row's number or key back: a click, an arrow, Add,
    Clone, Move, and the row a Delete lands on. Boards drop their own `updateUrl` calls and their `useUrlSelection`
    call. Writing the new row matters: `useUrlSelection` re-selects the address bar's row whenever the list's length
    changes, so a stale param would pull the selection back after every Add and Delete.
  - **Scrolling.** The handle carries `scrollTarget`, the index of the row the tools last selected plus a counter
    that changes each time. `VirtualizedSidebarList` scrolls to it (`scrollToItem(index, 'smart')`, as the boards' own
    scroll callbacks do now), and a list that draws itself scrolls to it the same way. A row added to Skills lands at
    row 2,613, so this is not optional.
- **`rowRevision`** is what boards read in place of `pasteRevision`. Classes, Enemies and States read `pasteRevision`
  today. `rowRevision` changes whenever `pasteRevision` does, and whenever an Add, Clone, Delete or Move lands, so
  editors that hold typed but unapplied input start over.
- **Boards that keep a copy of the selected row** re-read it whenever `rowRevision` changes, by calling the select
  function they already have from an effect:
  - Quests: `handleQuestListItemOnClickEvent`, and its category and tag twins
  - SDP: `syncSelectionWithPanel`
  - Crafting: the recipe and category click handlers
  - Proficiency: `syncSelectionWithConditional`

  Enemies already does this (`EnemiesBoard.tsx:150-180`). Without it, a clear or paste on those lists would be undone
  by the next field edit (Facts, keyed lists).
- **Edits go through updaters.**
  - Each keyed context gains an updater-form writer per list, for example
    `editQuests(update: (quests) => quests)`, built on `setConfig(prev => ...)`.
  - The existing whole-list setters stay for the boards' own field edits.
  - Tab components that take `onChange(list)` gain an `onEdit(update)` beside it.

#### Components (`presentation/components/board/`)

- **`RowToolsBar.tsx` (new).**
  - A slim bar under the list: Add, Clone and Delete as small labelled buttons, plus Move up and Move down where
    offered, and the row count ("603 rows").
  - A disabled button says why in its tooltip.
  - Mountable on its own, with the same handle, by a list that draws itself.
- **`RowToolsMenu.tsx` (new).**
  - One menu, opened where `useRowClipboard`'s right click put it. It takes that hook's menu props (position, Copy,
    Paste, Clear, close) plus the structural handlers.
  - The items, in order: Add, Clone, Delete | Copy (Ctrl+C), Paste (Ctrl+V), Clear (Del) | Move up, Move down | the
    list's extra items.
  - Disabled items say why.
  - Also mountable on its own.
  - `RowClipboardMenu` stops being drawn anywhere, and keeps only the types the hook uses.
- **`VirtualizedSidebarList.tsx`.**
  - Takes `rowTools` in place of `rowClipboard`, and draws the bar and the menu itself.
  - Rows may carry `searchText`, so search can match more than the label. SDP passes key and name, and drops its own
    search box (`SdpBoard.tsx:1471-1499`).
  - A row in a run shows the plain double arrow Enemies uses (`EnemiesBoard.tsx:519-523`), so a run looks the same
    everywhere.

### 1.5 The roster

"Draws" means the list stays where it is drawn today. "Shared list" means it moves onto `VirtualizedSidebarList`; a
list that keeps its own drawing mounts the bar and menu itself (D6, D7). "Copy" means the board keeps a copy of the
selected row and needs the re-read rule (1.4).

**Group 1: in scope.**

| # | List | Kind, key | New row, Add seed | Draws | Copy? | Today | Address bar (D4) |
|---|---|---|---|---|---|---|---|
| 1 | Actors (new) | numbered | `BLANK_ACTOR_ROW` (new, section 2.1) | shared list | no | no board | `actorId` |
| 2 | Classes | numbered | `BLANK_CLASS_ROW` (unverified guess, D11) | shared list | no (`ClassesBoard.tsx:81`) | copy, paste, clear | `classId` (new) |
| 3 | Skills | numbered | `BLANK_SKILL_ROW`; passes `getRows: skillsWithPendingEditApplied` | shared list | yes, already re-reads (`SkillsBoard.tsx:615-646`) | copy, paste, clear, arrows | `skillId` |
| 4 | Items | numbered | `BLANK_ITEM_ROW` | shared list | no | copy, paste, clear | `itemId` (new) |
| 5 | Weapons | numbered | `BLANK_WEAPON_ROW` | shared list | no | copy, paste, clear | `weaponId` (new) |
| 6 | Armors | numbered | `BLANK_ARMOR_ROW` | shared list | no | copy, paste, clear | `armorId` (new) |
| 7 | States | numbered | `BLANK_STATE_ROW` | shared list | yes, already re-reads (`StatesBoard.tsx:2680-2704`) | copy, paste, clear, arrows | `stateId` |
| 8 | Enemies | numbered | `BLANK_ENEMY_ROW` | its own list (D7) | yes, already re-reads | copy, paste, clear, arrows | `enemyId` |
| 9 | Quests | keyed, `key` | `buildNewQuest()` with its constant `neo-9999` replaced; seed `newQuest` (`QuestBoard.tsx:232-244`) | shared list | yes | menu: add/clone above and below, remove (`1104-1154`) | `questKey` |
| 10 | SDP panels | keyed, `key`; header keys end `___` | `createBlankSdpPanel(key, name)`; seed `newPanel` (`services/sdp/sdpPanelShape.ts:345`) | shared list | yes | menu, plus "Clone above/below from..." (`SdpBoard.tsx:366-397,2173-2252`), and an Add button when empty (`1517-1524`) | `sdpKey` |
| 11 | Crafting recipes | keyed, `key` | the literal in `handleAddNewRecipe`, constant `NEW-RECIPE`; seed `newRecipe` (`CraftingBoard.tsx:567-589`) | shared list | yes, with five more mirrored states (`295-313`) | menu (`1222-1260`) | `recipeKey` (new) |
| 12 | Proficiency conditionals | keyed, `key` | the literal in `handleAddNewConditional`, constant `NEW-CONDITIONAL-0`; seed `newConditional` (`ProficiencyBoard.tsx:287-298`) | shared list | yes | menu (`846-880`), snack messages | `conditionalKey` (new) |
| 13 | Omni pages | keyed, `key` | `createMonsterType`; seed `newType` (`omni-config.ts:78-99`) | shared list | no | Add Page, Move earlier and later, Delete (`OmniBoard.tsx:209-238`) | `pageKey` |
| 14 | Tag Lines | keyed, `key` | `createNotetagLine`; seed `newLine` | shared list | no | Add Line, Delete (`NotetagLinesBoard.tsx:183-198`) | `lineKey` |
| 15 | Difficulty layers | keyed, `key` | `hydrateLayer({}, index)` with a minted key; seed `newLayer` (`difficulty-config.ts:97`). The board edits only a layer's name and two states, so a new layer keeps the file defaults for the rest: cost 0, not enabled, locked, not hidden (D16) | shared list | no | nothing | `layerKey` |
| 16 | JABS Teams | keyed, numeric `id` | the literal in `addTeam`, id highest plus one (`JabsTeamsTab.tsx:137-150`) | shared list (its own rows today) | no | Add team, Delete | `teamId` |
| 17 | Quest Categories | keyed, `key` | the literal in `handleAddNewCategory`, `new-category-<count>`; seed `newCategory` (`QuestBoard.tsx:362-372`) | its own list, two-line rows (D6) | yes | Add in the card header, Clone and Delete on every row (`919-960`); `deleteCheck` keeps its refusal of the last category and its quest-count warning | none |
| 18 | Quest Tags | keyed, `key` | the literal in `handleAddNewTag`, `new-tag-<count>`; seed `newTag` (`433-438`) | its own list | yes | Add in the card header, Clone and Delete on every row, as Categories (`1005-1030`); `deleteCheck` keeps its quest-count warning | none |
| 19 | Crafting Categories | keyed, `key` | the literal in `handleAddCategory`, constant `NEW-CATEGORY`; seed `newCategory` (`CraftingBoard.tsx:650-661`) | its own list | yes | menu | none |
| 20 | Ingredient Types | keyed, `key`, lowercase word characters | `buildEmptyType()`, key `''`; seed `newtype` (`IngredientTypesTab.tsx:44-52`) | shared list | no | menu | none |
| 21 | Professions | keyed, `key`, lowercase word characters and `-` | `buildEmptyProfession()`, key `''`; seed `newprofession` (`ProfessionsTab.tsx:46-56`) | shared list | no | menu | none |
| 22 | Knowledge | keyed, `key`, lowercase word characters | `buildEmptyTag()`, key `''`; seed `newknowledge` (`KnowledgeTab.tsx:52-60`) | shared list | no | menu (no Clone above) | none |
| 23 | Knowledge Exchanges | keyed, `key`, lowercase word characters and `-` | `buildEmptyExchange()`, key `''`; seed `newexchange` (`KnowledgeExchangesTab.tsx:62-74`) | shared list | no | menu (no Clone above) | none |

**Group 2: not yet seen by Jeremy (D1).**

| # | List | Kind, key | New row, Add seed | Draws | Copy? | Today |
|---|---|---|---|---|---|---|
| 24 | SDP Subgroups | keyed, `key` | `createBlankSubgroup(index)`; seed `newSubgroup` (`SdpSubgroupsSection.tsx:32-40`); `prepareClone` keeps "(copy)" | its own rows | no | Add, Clone, Delete, Move on every row |
| 25 | SDP Families | keyed, `key` | `createBlankFamily(index)`, key `family_<index>`; seed `newFamily` (`SdpFamiliesSection.tsx:35-40`); `prepareClone` keeps "(copy)" | its own rows | no | Add, Clone (`_copy`), Delete, Move, as Subgroups (`77-130`) |
| 26 | JABS Food Groups | keyed, `key`, letters only | the literal in `handleAdd`, key `''`; letters-only seed `newgroup` (`JabsFoodTypesTab.tsx:80-94`) | its own list | no | Add, Delete |
| 27 | JABS Bosses | keyed, `key` | `createBossEncounter()` (`core/domain/valueObjects/boss-config.ts:615`) | its own list, two-line rows (key, map) | no | "New fight", and remove in the editor pane (`JabsBossesTab.tsx:51-70,81-104,125`) |

**Bosses is its own item, not part of this branch.** The J-ABS-Boss thread plans to add "end" reactions and switch
steps to this tab next. Folding Bosses in here would hold the whole branch hostage to that work, so it waits for that
work to merge and then takes the shared tools in a small PR of its own. That is the hard blocker the repo's one-PR
rule asks for.

### 1.6 Drag to move (P7, D17)

On keyed lists, a row can be dragged by a grip to anywhere in the list. Drag is one more way to trigger Move, so it
lands through the same sealed path: `rowRevision`, the moved rows selected as a run, the address bar, `scrollTarget`.
Numbered lists never show a grip.

- **`RowStructure.moveTo(identity, rows, selection, targetIndex)`**: a new planner that moves the selected rows as a
  block so the first lands at `targetIndex`. The one-step Move becomes `moveTo` with a target one row away, so the
  two can never disagree.
- **`useRowDrag` (new, `presentation/hooks/useRowDrag.ts`).** Pointer-based, modelled on the command list's drag
  (`mapEditor/views/commandList/CommandList.tsx:957-1050`):
  - A press on a row's grip captures the pointer. Nothing moves until the pointer travels past the command list's
    drag threshold.
  - The drag carries the whole run when the grabbed row is in it, otherwise just that row.
  - While dragging, a line between rows marks where the rows would land.
  - Releasing moves them there. Escape, or releasing outside the list, cancels.
  - It hands a list `gripProps(index)` for each row's grip and the marker's position, so the shared list and the lists
    that draw themselves wire it the same way.
- **Long lists.** The shared list draws only the rows on screen, so while the pointer sits within about 32 px of the
  list's top or bottom edge, the list scrolls that way on each animation frame (react-window's `scrollTo` by offset),
  and the marker keeps tracking.
- **The grip** is a small drag-handle icon at the left of every keyed row, drawn only when `canMove` is on.
- **Tests:**
  - `RowStructure.moveTo`, in its service test: down, up, a run, the run's own position as a no-op, and either end.
  - `useRowDrag`: the threshold, run versus single row, the target from a pointer position, cancel.
- **Acceptance L2:**
  - Drag an SDP panel from the top of the list to near the bottom; the list scrolls along, and the panel lands where
    the line was, selected.
  - Drag a Shift-click run of three recipes up; all three move together and stay selected.
  - Escape cancels.
  - No database list shows a grip.

### 1.7 Found along the way, all read and none run

1. **Cloning a recipe drops its tier.** `handleCloneRecipe` builds the clone field by field and leaves `tier` out
   (`CraftingBoard.tsx:591-620`; `Recipe` declares `tier`, `types/custom/Crafting.d.ts:34`). The shared Clone copies
   the whole row, which fixes it.
2. **Keys repeat.**
   - Every new quest gets `neo-9999`, every new recipe `NEW-RECIPE`, every new crafting category `NEW-CATEGORY`, and
     every new conditional `NEW-CONDITIONAL-0`.
   - Four sub-tab lists start a new row with an empty key.
   - Clone keeps the key on Quests, SDP panels (Clone from... too), Professions, Ingredient Types, Knowledge and
     Exchanges. Elsewhere a second clone repeats the first's `-COPY`.

   The key rule (1.3) fixes all of it.
3. **After a remove, the selection lands in three different places:**
   - the next row: Crafting, Professions, Ingredient Types, Knowledge, Exchanges
   - the previous row: Omni, Tag Lines
   - it stays put: SDP, Quests, Proficiency

   Only Proficiency confirms a delete. Quest Categories and Tags warn about the quests that use the row going.
4. **Global search opens a board without selecting the row** on Classes, Items, Weapons, Armors, Crafting and
   Proficiency (Facts, row tools). D4 fixes it.
5. **A steal tag typed in the Classes Note tab is put back on save** (Facts). It is not fixed here (D15). It is why the
   Actors model keeps no copy of any tag (2.1).
6. **Quest objectives are renumbered by position** on add, clone and delete (`QuestBoard.tsx:271,286,301`), while
   `<pageQuestCondition:[key, N]>` names an objective by its number. Objectives are a list inside an entry, so this
   is outside the plan (section 7).
7. **The picker's character preview crops frames bigger than 48 px** (Facts). D9.
8. **Two keyed writes in one event can lose the first**, because the keyed contexts' list setters build from the
   provider's own render (Facts). The tools sidestep it with updater-form writers. The boards' own field edits keep
   the old setters, so their exposure stays as it is today.
9. **The duo's equip types come from unslotted skills** that MZ's own editor can't see, so it can't offer their gear,
   and the game equips them with an opening event (Facts; Jeremy, 16:23). The Gear tab offers every item that fits
   the slot (2.5), so their real gear can be picked directly.

---

## 2. The Actors board

### 2.1 Data and route

- **`RPG_ActorDomainModel`** (`core/domain/entities/RPG_ActorDomainModel.ts`):
  - Add public fields for everything but the note's tags: `nickname`, `profile`, `classId`, `initialLevel`,
    `maxLevel`, `faceName`, `faceIndex`, `characterName`, `characterIndex`, `battlerName`, `equips` (a copied array)
    and `traits` (copied objects).
  - `toRmmz()` spreads `_original`, then writes every field back, the arrays copied again.
  - `syncNote()` returns `this.note` as it is.
- **The note is the only home of every tag.** No tag gets a field. Each tag control reads the note through its parser
  when it draws, and writes the whole note back through `patch({ note })`. The Note tab and the controls can never
  disagree, unlike the Classes board's steal tags (1.7, item 5).
- **Rows load and save untouched.**
  - `RPG_BaseDomainModel` normalizes the note when it loads a row (`RPG_BaseDomainModel.ts:23-24`). Acceptance A1
    proves Jerald's and Rupert's notes come through unchanged.
  - `equips` is written only when a slot is edited (2.5), so Rupert's four entries stay four.
  - The stored `maxLevel` is never written by this board.
  - **The first save writes Actors.json pretty-printed**, the editor's format and the one Jeremy prefers, with the
    same data, as already happened to States.json and Enemies.json (Facts).
- **`BLANK_ACTOR_ROW`** goes in `RowClear.ts`: MZ's own blank row (Facts) with `id: 0`. Its doc comment names the one
  project it was verified against.
- **The route.** A `BoardDefinition` in `platform/compositionRoot/routing.config.tsx`:
  - `id: 'actors'`, `title: 'Actors'`, `path: '/actors'` (where global search already links)
  - `group: 'Database'`, `featureFlag: 'db.actors'`, an MUI icon such as `Face`
  - first among the Database boards in `APP_ROUTES`, the way MZ's own database starts with Actors
- **The list.**
  - Labels read `${id}: ${name}`, like the other tables.
  - Searchable.
  - `useListRows` with the numbered identity and `urlParam: 'actorId'`.

### 2.2 Layout

- **Above the tabs, the actor's card,** read-only and always visible:
  - the face at 72 px, through `FacePicker.tsx`'s `Face`, which gets exported for it
  - the name and the nickname as written
  - the class's name
  - "Lv 100 → 255", the starting level and the max level the game will use (2.4)
  - small thumbnails of the walking sprite and the battler
- **Then the tabs:** **Profile | Growth | Gear & Traits | Ally | Note**.
- **No actor selected:** `BoardEmptyState`, as Classes does.
- **The editor environment.** The whole board sits inside `EditorEnvironmentProvider`, with
  `{ api: new HttpMapEditorApi({ apiBase: getJmzHttpApiBase(), clientId: 'data-editor' }), headers: new PluginHeaderStore() }`.
  It is created once per board mount, never on every render. That gives the face gallery, the sprite picker, the
  battler picker and the profile preview their image lists and URLs.

### 2.3 Profile

- **Name and Nickname**, as written. The duo's nicknames carry literal quotes, and those stay.
- **Profile**: a multiline field, with `MessagePreview` under it, so codes draw the way the status screen draws them.
  Database codes show as chips, the way Show Text's preview shows them (D12).
- **Face**: `FacePicker`, which saves the face sheet and the face index together.
- **Walking sprite**: a new `ActorCharacterPicker`.
  - Built from the character picker's parts, which get exported from a new
    `mapEditor/views/eventPage/characterSheetParts.tsx`, and `GraphicPicker` imports them back from there.
  - A sheet box and the sheet's grid. A `$` sheet is one character, at index 0.
  - No tile, direction or pattern controls.
- **The event editor's page graphic picker is part of this work** (Jeremy, 16:23). `EventEditor.tsx:398` draws
  `GraphicPicker`, so moving the parts out and fixing the crop both land there. Its cells and its live preview show
  big sheets whole, and normal sheets and tiles draw exactly as before (A8).
- **Battler**: `FilePicker` on `sv_actors`. The card shows the sheet's first 64 px frame.

### 2.4 Growth

- **Class**: a search box over `useClasses()`, reading `${id}: ${name}`.
- **Levels**, exactly as Jeremy drew them:
  ```
   Starting level      [ 100 ]
   Default max level     255        (greyed)
   True max level       1000        (greyed)
   [ Change these on the Level board ]
  ```
  - **Starting level** is a number from 1 up to the actor's max level: the stored `maxLevel` when it is under 99,
    otherwise `defaultBeyondMaxLevel`. That is J-LevelMaster's own rule.
  - **Default max level** shows `defaultBeyondMaxLevel`. Helper: "Every actor's max level, set on the Level board."
  - **True max level** shows `trueMaxLevel`. Helper: "Anything that raises a max level can lift it this far."
  - Both come from `useLevelConfig()`. While it loads (`levelConfig` is null), they show a dash and the starting
    level waits.
  - If the stored `maxLevel` is under 99, which only RPG Maker itself can set, a line says so: "Below 99, the game
    stops this actor at 50 instead of the default."
  - **The button** goes to `/level` carrying the current query, exactly as the rail does (`app.layout.tsx:62-65`), so
    clicking Actors in the rail comes back to the same actor. The tab resets to Profile.
- **Skill slots** (`<baseSlots:[FORMULA]>`):
  - A text field, checked against the plugin's own characters, `[+\-*/ ().\w]` (`sks/core/_metadata/initialization.js:39`,
    the same set as `NaturalGrowthQuadrantsParser`). A formula outside them is not written.
  - A preview line at levels 1, 50, 100 and the max level, through `GrowthParser.evaluateFormula`.
  - Emptying the field removes the tag, and the game falls back to its default.
  - When the class carries its own formula: "Your class adds its own: {formula}."
  - A new `BaseSlotsParser` reads the formula (`''` when absent) and writes it: it strips every `<baseSlots:[...]>`
    line and adds one only when the field is not empty.
- **Natural growth**: `NaturalGrowthQuadrantsEditor` with `note`, `onNoteChange`, `subjectId` (the actor's id) and
  `revision` (`rowRevision`), exactly as Classes uses it (`ClassesBoard.tsx:314-323`).

### 2.5 Gear & Traits

- **Starting equipment**: one row per System equip type, labelled from `SystemService.equipTypes`.
  - **What each row offers.** The Weapon row, and the second row under Dual Wield (trait code 55 on the actor or the
    class), offers weapons; every other row offers armors of that equip type. Each reads `${id}: ${name}` with its
    icon.
  - **No "can't equip" flag, and no filtering by class** (D13).
    - Chef Adventure hands out equip types through the classes' unslotted skills and their passive states (Facts).
      That is exactly what MZ's own list misses.
    - A check against the actor and the class would flag every piece of Jerald's and Rupert's gear.
    - So each row offers every item of its equip type, which the engine also requires, and nothing more.
  - **Writing.** `equips` changes only when a row does. It then grows to the edited slot's index plus one, filled
    with 0, and never shrinks. Entries past System's slots, such as the stored value for Chef Adventure's second
    Accessory slot, are kept as they are (D10).
- **Traits**: `TraitEditor` with `selectedTraits={actor.traits}` and `updateEnemyTraits={traits => patch({ traits })}`.
- **Passive states**: the Skills board's two pickers move into a shared `PassiveStatesFields` component
  (`components/passives/`).
  - It takes values and gives values back: `passiveStateIds`, `uniquePassiveStateIds` and
    `onChange(passive, unique)`. It never touches a note itself, because the skill model keeps those ids as fields
    and rewrites its tags from them on save (Facts).
  - Skills feeds it the model's fields, as it does today.
  - This board feeds it `PassiveGrantParser.readPassiveStateIds`/`readUniquePassiveStateIds` of the note, and writes
    `PassiveGrantParser.write` back into the note.

### 2.6 Ally

- **AI preset**: ten cards, each with its three axes as chips and one plain line.
  - The selected card is the note's preset, or Generalist marked "(default)" when the note has none.
  - A click writes `<defaultAi:VALUE>` with the value exactly as in the table below. No space follows the colon.
  - The new `DefaultAiParser` reads with the plugin's own pattern
    (`abs/ext/allyai/_metadata/initialization.js:68-69`), so a value the game would ignore never reads as chosen.
  - When the class carries a preset: "Your class sets Wizard, which wins."

  Starting copy:

  | Card | Value written | Axes | Line |
  |---|---|---|---|
  | Berserker | `berserker` | reckless, offense, frontline | Up close, always throwing its strongest skill. |
  | Guardian | `guardian` | careful, offense, frontline | Up close, attacking with what has worked before. |
  | Vanguard | `vanguard` | balanced, balanced, frontline | Up close, stepping in to help when someone is in danger. |
  | War Priest | `war-priest` | balanced, support, frontline | Up close, but heals, cleanses and buffs before it attacks. |
  | Skirmisher | `skirmisher` | balanced, offense, midline | Middle distance, all offense. |
  | Generalist | `generalist` | balanced, balanced, midline | Middle distance, stepping in to help when someone is in danger. The default. |
  | Cleric | `cleric` | careful, support, midline | Middle distance, healing, cleansing and buffing first. |
  | Artillery | `artillery` | careful, offense, backline | Far back, attacking with what has worked before. |
  | Wizard | `wizard` | balanced, offense, backline | Far back, all offense. |
  | Medic | `medic` | careful, support, backline | Far back, healing, cleansing and buffing first. |

- **Sight and Pursuit**:
  - Two number fields read and written through `JabsDataParser.readBattlerData` and `writeBattlerData`. Only these two
    are edited; the four enemy-only values pass through as they are.
  - 0 means unset: no tag, and the game's default.
  - When the class sets either one, the same "your class sets ..., which wins" line appears.
- **Can lead the party**: a switch. On means no tag. Off writes `<noSwitch>`, through a new `NoSwitchParser` that
  strips every `<noSwitch>` line and adds one when locked. Helper text when off: "The party can't switch to this actor
  as its leader."

### 2.7 Note

The raw note: a monospace multiline field, at least 20 rows, as on Classes (`ClassesBoard.tsx:325-337`).

### 2.8 Every tag the board writes

| Control | Writes | Removes it when |
|---|---|---|
| AI preset | `<defaultAi:wizard>` | never (Clear resets the whole row) |
| Skill slots | `<baseSlots:[5 + Math.floor(a.level/10)]>` | the field is emptied |
| Sight, Pursuit | `<sight:5>`, `<pursuit:15>` | set to 0 |
| Passive states | `<passive:[250]>`, `<uniquePassive:[...]>` | the picker is emptied |
| Can lead the party | `<noSwitch>` | the switch is on |
| Natural growth | as on Classes | as on Classes |

A parser rewrites the note only when its own control changes, so an untouched actor keeps its note byte for byte.

---

## 3. Tests

These follow the editor's conventions:

- the contract comment above each `describe`
- one `describe` per export
- Arrange, Act and Assert in every test
- each assertion on its own line
- `@vitest-environment jsdom` only where the DOM is needed

The files:

- **Services** (`test/services/rows/`):
  - New: `RowIdentity.test.ts`, `RowKeys.test.ts`, `RowStructure.test.ts`.
  - New keyed cases are added beside the existing `RowClipboard` and `RowClear` tests, which stay untouched.
  - Delete must be refused for a numbered selection that stops short of the last row, with a neighbouring selection
    that is allowed.
  - A key must be minted against a list holding the seed, its `2` and a gap at `4`.
- **Hook**: `test/presentation/hooks/useListRows.test.ts`.
  - Add, Clone, Delete and Move for both kinds.
  - Selecting by identity after the edit lands, with the board's select handler receiving the new index last, after
    any `rowRevision` change.
  - A moved run stays selected as a run.
  - Deleting a keyed run picked from the bottom up (click row 7, Shift-click row 5) leaves exactly one row selected,
    so the next Del can't clear rows nobody picked.
  - An emptied list calls `onSelectIndex(-1)`.
  - `getRows` is read before every action, structural ones included.
  - `deleteCheck` refusing stops the Delete; warning lets it through with the message. `prepareClone` runs on each copy.
  - Del still clears; the arrow keys wrap; the address bar gets the new key on Add.
  - The bar's disabled states and their reasons.
  - Keyed Paste and Clear keep the key.
  - A refused paste names both lists by `listLabel`.
  - `useRowClipboard.test.ts` stays untouched.
- **Key field**: `test/components/core/KeyTextField.test.tsx` for the `takenKeys` warning (a repeat warns, the row's
  own key does not) and `normalize`.
- **Parsers**: `BaseSlotsParser`, `DefaultAiParser` and `NoSwitchParser` tests.
  - Read and write.
  - A note that leaves the tag alone comes out byte for byte.
  - A note carrying other tags around it.
  - `DefaultAiParser` reads and writes `war-priest`, and reads `warpriest` as no preset.
- **Domain**: `test/core/domain/entities/ActorDomainEntity.test.ts`. Copies of Jerald's, Rupert's and Yelena's rows,
  written into the test as fixtures, go through the model and `toRmmz()` and come back deep-equal, with Rupert's
  four-entry `equips` intact. The test never reads the live game folder.
- **Values**: the `omni-config` and `notetag-lines-config` tests pass untouched after both delegate to `RowKeys`.
- **The preview fit (D9)**: in `test/mapEditor/render/characterCanvas.test.ts`, which stays otherwise untouched:
  - a 64 px frame drawn at size 56 lands whole and centred
  - a 48 px frame at size 56 lands exactly as before
  - the existing 12x24-at-96 test passes unchanged
- **Boards** stay untested, which is the repo's pattern. Logic that decides what gets written goes to a service and is
  tested there.

---

## 4. Packages and order

**One branch,** `feat/actors-board-and-list-tools`, from current `main`.

- It carries the uncommitted 2026-12-04 work (the `FacePicker` gallery, the "Add a command here" fix and their tests),
  since the Actors board reuses the gallery.
- `docs/event-comment-tags.md` stays out.
- One PR (D14). Bosses follows in a small PR of its own (1.5).

| Package | Covers | Starts | Done when |
|---|---|---|---|
| P1 Row services | `RowIdentity`, `RowKeys`, `RowStructure`; the identity parameter on `RowClipboard` and `RowClear`; Omni and Tag Lines delegate | first | the new tests pass; every existing row test passes untouched |
| P2 Hook and components | `useListRows`, `RowToolsBar`, `RowToolsMenu`, the `VirtualizedSidebarList` changes; the updater-form writers on the keyed contexts | after P1 | the hook tests pass; `useRowClipboard.test.ts` passes untouched |
| P3 Database boards | Classes, Skills, Items, Weapons, Armors, States, then Enemies (its own list mounts the bar and menu). Skills, States and Enemies delete their own arrow-key handlers (`SkillsBoard.tsx:885-912`, `StatesBoard.tsx:2934-2945`, `EnemiesBoard.tsx:385-400`); otherwise each press would move two rows | after P2 | each adds and clones at the end, deletes only the last rows, Del clears, copy and paste behave as before, one press of an arrow moves one row; typecheck, tests and lint pass |
| P4 Actors board | section 2; the passive pickers move out of Skills; the character parts move out of `GraphicPicker`; the `drawCharacterFrame` fit (D9) | after P3's first board, beside the rest of P3 | acceptance A1 to A8 |
| P5 Keyed lists, group 1 | rows 9 to 23, one at a time in roster order; D8's key field with `takenKeys` | after P2 | per list: Add, Clone, Delete and Move behave as 1.2; new keys follow 1.3; a clear or paste survives the next field edit; deleting the last row empties the editing pane without an error; its old menu or buttons are gone |
| P6 Group 2 (D1) | rows 24 to 26 | after P5 | the same as P5 |
| P7 Drag to move (D17) | 1.6: `RowStructure.moveTo`, `useRowDrag`, the grip and the marker on every keyed list, the shared list's edge scrolling | after P6 | its tests pass; acceptance L2 |
| Bosses, later | row 27, in a small PR of its own | once the J-ABS-Boss editor work has merged | the same as P5, built on top of that work |

**Size (estimate).** About 45 files:

- 8 new service and hook files
- 3 components
- about 22 existing board and tab files
- the Actors board in about 6 files: the board, five tab components and the card, split as the build finds best
- 3 parsers
- 1 preview fix
- about 10 new test files

The keyed boards are the biggest files in the app. `SdpBoard.tsx` runs to over 2,200 lines and `StatesBoard.tsx` to
over 4,000, so P5 is the longest package.

---

## 5. Acceptance

**How the checks run.**

- Every check runs on the dev stack against a scratch copy of Chef Adventure, never the live folder.
- The stack runs off-screen and muted, on its own ports and its own NW.js profile, exactly as
  `docs/bundle-and-play-plan.md` section 4 lays out. An editor already open on the desktop holds the default ports
  8080 and 3000.
- The editor is clicked through over the DevTools protocol, as that plan's P1 describes.
- Afterwards, `bun run typecheck` and `bun run test` in `app/` and `bun run lint` at the root all pass.

- **A1, untouched rows save untouched.**
  - Open Actors, visit all three actors and every tab, and change nothing: Save stays disabled, since nothing was
    written into a row.
  - Change Yelena's name and back, and Save. A bun script comparing the file before and after finds the parsed JSON
    deep-equal: every note the same string, Rupert's `equips` still four entries.
  - The file comes out pretty-printed, the editor's format (2.1), which is expected.
- **A2, levels.**
  - Yelena's Growth tab reads Starting level 100, Default max level 255, True max level 1000.
  - The button opens the Level board with Level Ceiling at the top.
  - The rail's Actors entry comes back to Yelena.
  - The starting level box will not go past 255.
- **A3, rows.**
  - Add makes row 4: MZ's blank row with `id` 4, selected. Delete removes it.
  - With row 2 selected, Delete is greyed and its tooltip gives the reason.
  - Clone on Jerald makes row 4, a copy of Jerald with `id` 4.
  - Del on row 4 clears it back to blank.
- **A4, tags.**
  - Each control writes exactly the shape in 2.8.
  - An edit made in the Note tab shows in the matching control on switching tabs, and the reverse.
  - Saving writes what the note says.
- **A5, pictures.**
  - The face gallery lists `img/faces`.
  - The sprite picker shows `$chara_je` whole (if D9).
  - The battler picker lists `img/sv_actors`.
- **A6, search.** Global search for "Jerald" opens `/actors?actorId=1` with Jerald selected.
- **A7, the game.** This one runs the real game, not the bundle plan's recorder.
  - **Launch:** NW.js on the scratch copy's own folder, `test` first, under Xvfb with `WAYLAND_DISPLAY` unset and no
    sound, with its own `--user-data-dir` and a `--remote-debugging-port`.
  - **Drive it** over the DevTools protocol with `Runtime.evaluate` in the game's page:
    `DataManager.setupNewGame(); SceneManager.goto(Scene_Map); $gameParty.addActor(3);` (unverified: this script has
    never run against Chef Adventure; its title flow or plugins may need a different start).
  - **Then read:**
    - `$gameActors.actor(3).level` is 100.
    - `$gameActors.actor(3).getDefaultAllyAI()` is the preset the Ally tab shows
      (`abs/ext/allyai/objects/Game_Actor.js:100-130`).
    - `$gameActors.actor(3).switchLocked()` is true with "Can lead the party" off and false with it on. That is the
      check J-ABS's party rotate makes (`abs/core/managers/JABS_Engine.js:1886-1905,1991-2003`).
- **A8, the event editor's picker and the door thumbnails.** In the map editor, open an event page's graphic picker
  and choose `$chara_je`:
  - Its cell and the live preview show the whole character.
  - A normal sheet such as `Actor1`, a `!` sheet and a tile draw exactly as before.
  - The transfer-pair door thumbnails, the third caller of the same drawing code, look exactly as before
    (`PairChoiceFields.tsx:74`).
- **L1, for each keyed list in P5 and P6:**
  - Add twice gives two different keys.
  - Clone keeps everything but the key.
  - Delete in the middle selects the row that moved up.
  - Clear, then a field edit, keeps the clear.
  - Copy and paste between two windows keeps the target's key.

---

## 6. Decisions (Jeremy's), with defaults

Unless marked Settled, each stands at its default until Jeremy changes it.

| # | Decision | Default |
|---|---|---|
| D1 | Group 2 lists in this work | **Settled 16:23 ("rope em in"): yes** for SDP Subgroups, SDP Families and Food Groups. Bosses waits for the J-ABS-Boss editor work, then gets its own small PR (1.5) |
| D2 | Move up and Move down on keyed lists, replacing "Add new above" and "Clone above" | **Yes**, as buttons in the bar and items in the menu. Omni and SDP Subgroups already have Move buttons; Add and Clone then always go below |
| D3 | The arrow keys move the selection on every list | **Yes**, wrapping at either end as Skills and States do today, with nothing new on Shift. The three boards' own handlers go (P3) |
| D4 | Every main list keeps its selection in the address bar, under the names global search already uses | **Yes** for the main lists in the roster; no for sub-tab lists |
| D5 | Copy and Paste on keyed lists | **Yes.** Paste keeps the key of the row it lands on and never grows the list; a copy is marked with its list |
| D6 | Two-line rows (Quest Categories show the key, Bosses show the map) | **Keep their own drawing** and mount the bar and menu, so no second line is lost |
| D7 | Enemies' own list (family colours, name styles) | **Keep it** and mount the bar and menu. Moving it onto the shared list is possible through each row's styles, but buys nothing here |
| D8 | A duplicate-key warning in the key field | **Yes.** It warns and blocks nothing |
| D9 | The character preview crop | **Settled 16:23: fix it** in `drawCharacterFrame`. The scale becomes `Math.min(size / TILE_SIZE, size / Math.max(frame.width, frame.height))`, centring only when that shrinks the frame. A frame up to 48 px draws exactly as today, so the pinned test stands, and a bigger one fits the cell whole. That fixes the Actors sprite preview and the event editor's page graphic picker, and leaves the transfer-pair door thumbnails as they are (A8). The 2026-10-10 map-view bug stays out, its cause unknown |
| D10 | Chef Adventure's second Accessory slot on the Gear tab | **No.** System's five slots; whatever is stored past them is kept. The alternative is a sixth "Accessory" row for every actor, which ties the editor to this one game |
| D11 | Add on Classes writes the conservative blank class, which has not been verified against MZ | **Yes.** It is a valid class with no stats or traits; a verified row can replace it later |
| D12 | Text codes in the profile preview | **Chips**, the way Show Text's preview shows them ("Actor 1"), since an actor's name can change in game |
| D13 | Flag starting gear the actor can't equip | **Not in this PR.** An actor-and-class check flags all of the duo's gear (Facts; 1.7, item 9). Real validation is D19 |
| D14 | One PR or two for the packages | **Settled 16:23: one**, built in the package order above. Bosses is separate |
| D15 | Fix the Classes board's steal tags being put back on save | **Not here.** It is noted, and fixed on its own |
| D16 | Give the Difficulty board fields for cost and the enabled, unlocked and hidden switches, so a layer added there can be finished there | **No.** A new layer starts from the file's defaults; those fields can follow on their own. Its key, which the board can't edit today, gets a field under D8 |
| D17 | Drag a row by a grip to move it on keyed lists, beside the Move buttons | **Pitched 17:10: in, as P7** (1.6). It's Move with a different trigger, and this PR touches every keyed list anyway. The map editor already drags commands by a grip (`mapEditor/views/commandList/CommandRow.tsx:301-332`) and maps in the tree (`workspace/panels/MapTreePanel.tsx:150-156,465-485`). Numbered lists never get it |
| D18 | The format database tables save in | **Settled 17:10: pretty-printed**, as the editor already writes them. Jeremy: "I prefer conventional pretty-printing like REAL DEVELOPER's JSON should look." No server change |
| D19 | Equipment validation: the Gear tab knows what an actor can really equip, following everything the game counts (class Add Skill traits, unslotted skills and their passive states, the gear's own traits, and the rest) | **Pitched 17:10: its own work item, right after this PR** (section 7) |

---

## 7. Later, not in this plan

- **The lists inside an entry**: quest objectives, enemy extra drops, recipe components, proficiency requirements,
  profession tiers, boss routine steps.
- **Quest objectives' numbering**: they are renumbered by position while events name them by number (1.7, item 6).
- **The map view's `$` drawing bug** from 2026-10-10.
- **Equipment validation** (D19), its own plan right after this PR. The Gear tab marks what an actor can really
  equip, by following every source the game counts:
  - Equip Weapon, Equip Armor, Seal Equip and Dual Wield traits on the actor, the class and the gear itself
  - the skills the class adds (Add Skill traits) and learns by the starting level
  - which of those J-SkillSlots treats as unslotted
  - the passive states J-Passive grants from those skills, from the actor and the class, and from the gear
  - those states' traits

  Its plan reads J-Passive's passive sources in full, and tests against CA's real kits: the duo's gear passes, and
  gear outside their Equip skills fails. One thing it must answer by running the game: whether gear set in the
  database survives the game's start, before CA's opening event equips the duo. Classes ("what this class can wear")
  and Weapons and Armors ("who can wear this") could use the same resolver.
- **The event editor's second pass** (Jeremy: "we can do a second pass to fix that"): everything it needs beyond the
  page graphic picker. One candidate: Change Actor Images (command 322) edits its face and character as bare file
  names with separate index numbers (`mapEditor/core/commands/builtin/systemSettings.ts:87-100`, drawn by
  `FileNameControl`, `views/commandList/FieldControl.tsx:409-429,518-532`). After this work it could use the face
  gallery and the sprite picker the Actors board uses.
- **The Classes board's steal tags** (D15).
- **The keyed boards' own field edits** still write through whole-list setters (1.7, item 8).
