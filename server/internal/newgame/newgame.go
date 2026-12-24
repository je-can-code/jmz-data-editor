// Package newgame reads what a new game starts with, as far as the map editor needs it. The editor shows
// each event's page as a fresh save would at the clock's time, and a page may wait for an actor in the
// party, so it needs the party a new game seats; and it marks where the party starts on that map, drawn as
// the party's leader, so it needs the start and the leader's look.
package newgame

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// NewGame is what a new game starts with: the actors in its party, by id, in the order they are seated,
// and where the party starts. A new game holds no items and turns no switch on, so there is nothing else
// to say.
type NewGame struct {
	Party []int `json:"party"`
	Start Start `json:"start"`
}

// Start is where a new game puts the party, and how the player looks standing there: System.json's start
// map and tile, and the character of the party's leader, the first actor seated, as Game_Player#refresh
// draws the player. A party of nobody has no leader, whose character name is empty, as the engine leaves
// the player with no picture then. A project with no System.json starts on map 0, which is no map.
type Start struct {
	MapId          int    `json:"mapId"`
	X              int    `json:"x"`
	Y              int    `json:"y"`
	CharacterName  string `json:"characterName"`
	CharacterIndex int    `json:"characterIndex"`
}

// startingSystem is System.json as a new game reads it: the starting party, and where it starts.
type startingSystem struct {
	PartyMembers []int `json:"partyMembers"`
	StartMapId   int   `json:"startMapId"`
	StartX       int   `json:"startX"`
	StartY       int   `json:"startY"`
}

// actorRow is one row of Actors.json as a new game reads it: whether there is a row at all, and the
// character the actor walks the map as.
type actorRow struct {
	CharacterName  string `json:"characterName"`
	CharacterIndex int    `json:"characterIndex"`
}

// Read reads what a new game starts with in the project at root. The party is seated as
// Game_Party#setupStartingMembers seats it: System.json's starting party, keeping each actor Actors.json
// has a row for, in order. The start is System.json's, and the player looks like the first actor seated.
// A project with no System.json starts with nobody, and one with no Actors.json has nobody to seat; a
// file that is not valid JSON fails the answer, naming the file.
func Read(root string) (*NewGame, error) {
	dataDir := filepath.Join(root, "data")
	system := startingSystem{}
	if err := readJson(dataDir, "System.json", &system); err != nil {
		return nil, err
	}

	actors := []*actorRow{}
	if err := readJson(dataDir, "Actors.json", &actors); err != nil {
		return nil, err
	}

	// an actor is seated only when its row exists, as $gameActors.actor answers nobody for a missing row.
	party := []int{}
	for _, actorId := range system.PartyMembers {
		if actorId >= 0 && actorId < len(actors) && actors[actorId] != nil {
			party = append(party, actorId)
		}
	}

	// the player is drawn as the leader, the first actor seated; with nobody seated it has no picture.
	start := Start{MapId: system.StartMapId, X: system.StartX, Y: system.StartY}
	if len(party) > 0 {
		leader := actors[party[0]]
		start.CharacterName = leader.CharacterName
		start.CharacterIndex = leader.CharacterIndex
	}

	return &NewGame{Party: party, Start: start}, nil
}

// readJson decodes one data file into target, leaving target as it is when the file does not exist.
func readJson(dataDir string, file string, target any) error {
	content, err := os.ReadFile(filepath.Join(dataDir, file))
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}

	if err := json.Unmarshal(content, target); err != nil {
		return fmt.Errorf("data/%s: %w", file, err)
	}

	return nil
}
