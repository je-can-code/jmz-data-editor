# Junk never saved: a validation gate for the editor (planned 2026-12-09, not built)

Jeremy, 2026-12-09: "we should just block bad values from entering at all. However we also would need to do a full
sweep over EVERYTHING to ensure we don't start broken once it's turned on. Is that viable? TLDR; don't allow saving with
junk data." Then, asked to write it up: "save it for now. That doesn't really happen often or anything so I'm not super
worried." So this is parked, low priority, and nothing here is decided beyond what the Decided section says.

## What already exists

- **The editor refuses at entry wherever a control knows the rules.** A value refused in a box never reaches the
  document, so it can never be saved; it only sits in the box. That covers the command inputs, JSON fields, raw JSON,
  the Note box's blueprint link, and the JABS section's numbers and motion settings. Since the Save & Close work, a
  refusal still standing in a box also keeps Save and close from closing the window over it (`windowTelling.ts`).
- **The full sweep exists, in Chef Adventure:** `bun run validate` (`ca/tools/validate/`). Its checks are the parse
  floor, housekeeping, plugin drift, notetags, config references, text codes, scripts, sprites, start position and the
  map tree. On 2026-12-09 it found nothing on `polish/deluge-valley`, across 578 data files, 72,767 tags in 49,378 notes
  and comment lines, 38,151 ids, 8,800 text codes and 12,076 sprite names. So a gate turned on today starts clean.
- **One rulebook, already published:** `js/plugins/j/manifest.json`, which the rmmz-plugins build writes and `hotfix`
  mirrors into the game. It carries 838 notetag entries (each a label, its names, a pattern and flags), the comment gate
  J-Base applies to comment lines, and the id tables and id targets that say which payload values name database rows.
  The validator holds no tag knowledge of its own, and the editor must not either.

## The gap

- **Free text.** Comment lines in every command list, and note boxes, take any text, so a mistyped tag can enter
  there and parse as nothing, forever, without a sound. A tag that matches no pattern, a tag line the comment gate drops
  before any plugin reads it, and an id that names a blank row all slip through.
- **Saves check nothing.** A window writes whatever its documents hold.

## The plan

1. **Serve the manifest.** The Go API serves `js/plugins/j/manifest.json` the way it serves `js/plugins.js` (see the
   plugins.js route in `server/internal/api/handler.go`). The UI reads it once per project load.
2. **Port the notetag check.** `ca/tools/validate/checks/notetags.js` is the reference; read it in full before porting.
   It judges only J-tag-shaped tokens (`<name>` or `<name:payload>`, a single-word name) in two ways, well-formedness
   (some plugin's pattern matches) and resolution (every id the payload names resolves), applies the comment gate to
   comment lines, and passes the editor's own `<blueprint:[...]>` link only in an event's note, spelled as the editor
   writes it. The port reads every rule from the manifest and writes none down itself.
3. **Refuse at entry.** Comment lines and note boxes check each tag as it is typed. A finding refuses the text the way
   every box refuses (kept, marked, the reason shown with it, standing in the window), so nothing new can carry junk in.
4. **Refuse at save.** Before a window writes a file, it runs the same check over that file and refuses to save while
   it holds junk, listing each finding with where it is (map, event, page, line) and a way to jump there. The window
   stays open.
5. **Gate the file being saved, never the whole project.** Junk that arrived from outside the editor (MZ, a bulk
   script, a plugin renaming a tag) on one map must not stop the author saving another. The validator still reports
   it.

## Tests

- Made-up mock data only, never the game's live files (his rule from 2026-11-08). A small mock manifest beside small
  mock documents, each fixture carrying a near-miss sibling that must survive.
- The port mirrors the validator's own cases: run `bun run validate:selftest` in CA and cover the same shapes.
- Prove the gate by mutation the way the Save & Close work was proved: break each guard on purpose and watch a test
  notice.

## Related

- **A tag helper for comments** (his idea the same day): search the manifest's tags by name, insert one into a comment
  well formed, and let the line check itself as it is typed. That is the friendly half of step 3.
- **The four event comment tags** (`docs/event-comment-tags.md`, parked 2026-11-18): real controls for the tags the
  game leans on hardest, so most comment tags never need typing at all.

## Decided

- Turn it on only while `bun run validate` is green in CA, so the gate never starts broken.
- One rulebook: the manifest. Nothing about any plugin's tags is written into the editor.

## Decisions still open

- Whether the gate also takes the validator's other checks (text codes, sprites, scripts) or notetags alone.
- Where the save gate lives: in the UI, one TypeScript implementation shared with the entry check, or in the Go API,
  which every writer passes through but which would need a second implementation in Go.
- Which of the data editor's boxes still edit a note as free text, and whether they are in scope.
- Whether junk already in the file being saved, which the session did not add, blocks that save too. Proposed: yes,
  since validate keeps the project green, so anything there is news.
