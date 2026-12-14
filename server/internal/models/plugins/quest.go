package plugins

import "encoding/json"

// QuestConfiguration is the root shape of data/config.quest.json (Questopedia editor export).
type QuestConfiguration struct {
	Quests     []QuestDefinition `json:"quests"`
	Tags       []QuestTag        `json:"tags"`
	Categories []QuestCategory   `json:"categories"`
}

// QuestDefinition is one quest header plus its objectives.
type QuestDefinition struct {
	Name             string           `json:"name"`
	Key              string           `json:"key"`
	CategoryKey      string           `json:"categoryKey"`
	TagKeys          []string         `json:"tagKeys"`
	UnknownHint      string           `json:"unknownHint"`
	Overview         string           `json:"overview"`
	RecommendedLevel int              `json:"recommendedLevel"`
	Objectives       []QuestObjective `json:"objectives"`
	IconIndex        int              `json:"iconIndex"`
}

// QuestObjective is one step toward completing a quest.
//
// Key is the name events reach the step by: the progress-quest command, the page and choice tags, and the script
// calls. It holds only letters, digits, underscores, dots and hyphens, is unique within its quest, and is never a quest
// state word or a plain number, which the game's tags would read as something else. The step's place in the list is
// its order, so nothing here numbers it. Key leads the struct because the file's field order follows it.
type QuestObjective struct {
	Key             string             `json:"key"`
	Type            string             `json:"type"`
	Description     string             `json:"description"`
	Logs            QuestObjectiveLogs `json:"logs"`
	Fulfillment     QuestFulfillment   `json:"fulfillment"`
	HiddenByDefault bool               `json:"hiddenByDefault"`
	IsOptional      bool               `json:"isOptional"`
}

// QuestObjectiveLogs is journal copy for each objective lifecycle state.
type QuestObjectiveLogs struct {
	Inactive  string `json:"inactive"`
	Active    string `json:"active"`
	Completed string `json:"completed"`
	Failed    string `json:"failed"`
	Missed    string `json:"missed"`
}

// QuestFulfillment carries every fulfillment subtype so unknown JSON keys still round-trip per objective.
type QuestFulfillment struct {
	Indiscriminate QuestIndiscriminateData `json:"indiscriminate"`
	Destination    QuestDestinationData    `json:"destination"`
	Fetch          QuestFetchData          `json:"fetch"`
	Slay           QuestSlayData           `json:"slay"`
	Quest          QuestKeysData           `json:"quest"`
}

// QuestIndiscriminateData is the freeform / tutorial-style fulfillment block.
type QuestIndiscriminateData struct {
	Hint string `json:"hint"`
}

// QuestDestinationData is the rectangle / map fulfillment block.
type QuestDestinationData struct {
	MapId int `json:"mapId"`
	X1    int `json:"x1"`
	X2    int `json:"x2"`
	Y1    int `json:"y1"`
	Y2    int `json:"y2"`
}

// QuestFetchData is the collect / deliver items fulfillment block.
type QuestFetchData struct {
	Type   int `json:"type"`
	Id     int `json:"id"`
	Amount int `json:"amount"`
}

// QuestSlayData is the defeat N enemies fulfillment block.
//
// A block naming an enemy (Id above 0) hunts that one enemy and nothing else, and the game ignores every mutant
// criterion beside it. A block naming none hunts mutants instead, as soon as any criterion is set: Mutant for any
// mutant at all, MinTier for stripes at least that strong, and StateIds for wearing at least one of those states,
// all of them required together. Label is what the quest log calls a mutant hunt's targets.
//
// None of these four carry omitempty: the game reads them straight off the file, so a mutant hunt only ever works
// when every one of them is written down.
type QuestSlayData struct {
	Id       int               `json:"id"`
	Amount   int               `json:"amount"`
	MinTier  int               `json:"minTier"`
	Mutant   bool              `json:"mutant"`
	StateIds QuestSlayStateIds `json:"stateIds"`
	Label    string            `json:"label"`
}

// QuestSlayStateIds is the list of states a mutant hunt asks its targets to wear, any one of them.
//
// Go marshals a nil slice to null, and the game reads this list's length whenever a slay objective that names no
// enemy judges a kill, so null arrives as a value with no length and throws mid-fight, where an empty list simply
// means "no state required". Every objective written before mutant hunts existed carries no list at all, which reads
// in as nil, so each of them reaches this case the first time it is saved again.
type QuestSlayStateIds []int

// MarshalJSON writes an empty state list as [] instead of letting a nil slice become null.
func (stateIds QuestSlayStateIds) MarshalJSON() ([]byte, error) {
	if stateIds == nil {
		return []byte("[]"), nil
	}

	return json.Marshal([]int(stateIds))
}

// QuestKeysData is the prerequisite quest keys fulfillment block.
type QuestKeysData struct {
	Keys []string `json:"keys"`
}

// QuestTag is a quest grouping tag row.
type QuestTag struct {
	Key       string `json:"key"`
	Name      string `json:"name"`
	IconIndex int    `json:"iconIndex"`
}

// QuestCategory is a quest category row.
type QuestCategory struct {
	Key       string `json:"key"`
	Name      string `json:"name"`
	IconIndex int    `json:"iconIndex"`
}
