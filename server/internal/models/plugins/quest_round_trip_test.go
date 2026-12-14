package plugins

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

// decodeQuestsStrictly reads the quest configuration the way the API's read does (store.Load): a field the model does
// not declare, at any depth, is an error rather than something quietly dropped.
func decodeQuestsStrictly(t *testing.T, raw []byte) QuestConfiguration {
	t.Helper()

	var config QuestConfiguration
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&config); err != nil {
		t.Fatal(err)
	}

	return config
}

// questFileWithSlay wraps one slay block in the smallest quest file that holds it: one quest with one objective.
func questFileWithSlay(slay string) []byte {
	return []byte(`{
		"quests": [
			{
				"name": "Anomaly: Wave 1", "key": "hunt-101", "categoryKey": "hunt", "tagKeys": [],
				"unknownHint": "", "overview": "", "recommendedLevel": 0, "iconIndex": 0,
				"objectives": [
					{
						"key": "thin-out", "type": "slay", "description": "Thin out the mutants.",
						"logs": { "inactive": "", "active": "", "completed": "", "failed": "", "missed": "" },
						"fulfillment": {
							"indiscriminate": { "hint": "" },
							"destination": { "mapId": -1, "x1": -1, "x2": -1, "y1": -1, "y2": -1 },
							"fetch": { "type": 0, "id": -1, "amount": -1 },
							"slay": ` + slay + `,
							"quest": { "keys": [] }
						},
						"hiddenByDefault": true, "isOptional": false
					}
				]
			}
		],
		"tags": [],
		"categories": []
	}`)
}

// writtenSlay reads a quest file in strictly, writes the model back out, and hands back the one slay block it holds,
// canonicalized so spacing and key order do not count.
func writtenSlay(t *testing.T, original []byte) string {
	t.Helper()

	config := decodeQuestsStrictly(t, original)
	written, err := json.Marshal(config.Quests[0].Objectives[0].Fulfillment.Slay)
	if err != nil {
		t.Fatal(err)
	}

	return decodeBlock(t, written)
}

// TestQuestSlayRoundTripPreservesAMutantHunt holds that every criterion a mutant hunt is written with survives a load
// and a save, since the game reads each one straight off the file.
func TestQuestSlayRoundTripPreservesAMutantHunt(t *testing.T) {
	// Arrange- a hunt naming no enemy, with every criterion set to something other than its default.
	slay := `{ "id": -1, "amount": 10, "minTier": 3, "mutant": true, "stateIds": [ 376, 386 ], "label": "striped beasts" }`
	original := questFileWithSlay(slay)

	// Act.
	written := writtenSlay(t, original)

	// Assert- the same block, value for value.
	if written != decodeBlock(t, []byte(slay)) {
		t.Errorf("the round trip changed the hunt:\n got %s\nwant %s", written, decodeBlock(t, []byte(slay)))
	}
}

// TestQuestSlayWritesEveryCriterionForAnObjectiveThatPredatesMutantHunts holds that a slay block written before
// mutant hunts existed comes back out with all four criteria at their defaults, and its state list as [] rather than
// null, which the game could not read the length of.
func TestQuestSlayWritesEveryCriterionForAnObjectiveThatPredatesMutantHunts(t *testing.T) {
	// Arrange- the shape every slay objective had before mutant hunts: an enemy and an amount, nothing else.
	original := questFileWithSlay(`{ "id": 7, "amount": 1 }`)
	want := decodeBlock(t, []byte(`{ "id": 7, "amount": 1, "minTier": 0, "mutant": false, "stateIds": [], "label": "" }`))

	// Act.
	written := writtenSlay(t, original)

	// Assert.
	if written != want {
		t.Errorf("the old objective did not come back out whole:\n got %s\nwant %s", written, want)
	}
}

// TestQuestSlayWritesAnExplicitNullStateListAsEmpty holds the same for a state list written down as null, which reads
// in as nil exactly like a missing one does.
func TestQuestSlayWritesAnExplicitNullStateListAsEmpty(t *testing.T) {
	// Arrange.
	original := questFileWithSlay(`{ "id": -1, "amount": 5, "minTier": 0, "mutant": true, "stateIds": null, "label": "mutants" }`)
	want := decodeBlock(t, []byte(`{ "id": -1, "amount": 5, "minTier": 0, "mutant": true, "stateIds": [], "label": "mutants" }`))

	// Act.
	written := writtenSlay(t, original)

	// Assert.
	if written != want {
		t.Errorf("a null state list was not written as empty:\n got %s\nwant %s", written, want)
	}
}

// TestQuestObjectiveWritesItsKeyFirst holds that an objective is written key first, its fields in the model's order, so
// a file laid out by anything else in the same order matches the editor's own save byte for byte.
func TestQuestObjectiveWritesItsKeyFirst(t *testing.T) {
	// Arrange- the smallest quest file, its one objective keyed "thin-out".
	config := decodeQuestsStrictly(t, questFileWithSlay(`{ "id": 7, "amount": 1 }`))

	// Act.
	written, err := json.Marshal(config.Quests[0].Objectives[0])
	if err != nil {
		t.Fatal(err)
	}

	// Assert- the key as written, ahead of every other field.
	if !bytes.HasPrefix(written, []byte(`{"key":"thin-out","type":"slay",`)) {
		t.Errorf("the objective was not written key first:\n got %s", written)
	}
}

// TestQuestObjectiveRefusesTheRetiredNumericId holds that a file still numbering its objectives is refused, rather than
// read with every key blank, which the next save would write back out for good.
func TestQuestObjectiveRefusesTheRetiredNumericId(t *testing.T) {
	// Arrange- the same file, its objective numbered the old way instead of keyed.
	keyed := questFileWithSlay(`{ "id": 7, "amount": 1 }`)
	numbered := bytes.Replace(keyed, []byte(`"key": "thin-out"`), []byte(`"id": 0`), 1)
	if bytes.Equal(keyed, numbered) {
		t.Fatal("the fixture was not renumbered, so this test would prove nothing")
	}

	// Act- read the way the API's read does.
	var config QuestConfiguration
	decoder := json.NewDecoder(bytes.NewReader(numbered))
	decoder.DisallowUnknownFields()
	err := decoder.Decode(&config)

	// Assert- refused, naming the field the model no longer has.
	if err == nil || !strings.Contains(err.Error(), `unknown field "id"`) {
		t.Errorf("a numbered objective was not refused: %v", err)
	}
}
