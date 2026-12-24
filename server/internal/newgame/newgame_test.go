package newgame

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"jmz-data-editor/server/internal/gametest"
)

// A new game's party owes the map editor exactly who Game_Party#setupStartingMembers seats: System.json's
// starting party, in order, keeping each actor whose Actors.json row exists and dropping one whose row is
// empty, past the end, or below it. A project missing either file starts with nobody, and a file that is
// not JSON fails, naming the file.

// writeDataFile writes one file into a project's data folder.
func writeDataFile(t *testing.T, root string, name string, content string) {
	t.Helper()

	dataDir := filepath.Join(root, "data")
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dataDir, name), []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}

// TestReadSeatsTheStartingPartyWhoseRowsExist covers the party itself: actors 3 and 1 seated in that
// order, actor 2's empty row, actor 7 past the end and actor -1 below it left out, beside a field the read
// does not need.
func TestReadSeatsTheStartingPartyWhoseRowsExist(t *testing.T) {
	// Arrange.
	root := t.TempDir()
	writeDataFile(t, root, "System.json", `{"partyMembers":[3,2,7,1,-1],"switches":["","Door Open"]}`)
	writeDataFile(t, root, "Actors.json", `[null,{"id":1,"name":"Jerald"},null,{"id":3,"name":"Rupert"}]`)

	// Act.
	newGame, err := Read(root)

	// Assert.
	if err != nil {
		t.Fatal(err)
	}
	if reflect.DeepEqual(newGame.Party, []int{3, 1}) == false {
		t.Errorf("seated %v", newGame.Party)
	}
}

// TestReadStartsWhereSystemSaysDrawnAsTheLeader covers the start: System.json's map and tile, drawn as
// the first actor seated. Actor 2 heads the starting party but has no row, so actor 3, seated first, is
// the leader; actor 1 has a row and a look of its own but is not in the party, and must not be drawn.
func TestReadStartsWhereSystemSaysDrawnAsTheLeader(t *testing.T) {
	// Arrange.
	root := t.TempDir()
	writeDataFile(t, root, "System.json", `{"partyMembers":[2,3],"startMapId":476,"startX":17,"startY":20}`)
	writeDataFile(t, root, "Actors.json", `[null,{"id":1,"characterName":"Actor1","characterIndex":5},null,{"id":3,"characterName":"$Jerald","characterIndex":0}]`)

	// Act.
	newGame, err := Read(root)

	// Assert.
	if err != nil {
		t.Fatal(err)
	}
	expected := Start{MapId: 476, X: 17, Y: 20, CharacterName: "$Jerald", CharacterIndex: 0}
	if newGame.Start != expected {
		t.Errorf("started at %+v", newGame.Start)
	}
}

// TestReadStartsWithNoLeaderWhenNobodyIsSeated covers a starting party of nobody: the start tile still
// reads, and the player has no picture, as the engine leaves it.
func TestReadStartsWithNoLeaderWhenNobodyIsSeated(t *testing.T) {
	// Arrange: actor 1 has a look, but the party seats nobody.
	root := t.TempDir()
	writeDataFile(t, root, "System.json", `{"partyMembers":[],"startMapId":4,"startX":5,"startY":6}`)
	writeDataFile(t, root, "Actors.json", `[null,{"id":1,"characterName":"Actor1","characterIndex":5}]`)

	// Act.
	newGame, err := Read(root)

	// Assert.
	if err != nil {
		t.Fatal(err)
	}
	expected := Start{MapId: 4, X: 5, Y: 6, CharacterName: "", CharacterIndex: 0}
	if newGame.Start != expected {
		t.Errorf("started at %+v", newGame.Start)
	}
}

// TestReadStartsWithNobodyWithoutTheFiles covers a project with no System.json, and one with no
// Actors.json: an empty party, never null.
func TestReadStartsWithNobodyWithoutTheFiles(t *testing.T) {
	// Arrange: one project with neither file, one with only System.json.
	bare := t.TempDir()
	systemOnly := t.TempDir()
	writeDataFile(t, systemOnly, "System.json", `{"partyMembers":[1,2]}`)

	for _, root := range []string{bare, systemOnly} {
		// Act.
		newGame, err := Read(root)

		// Assert.
		if err != nil {
			t.Fatal(err)
		}
		if newGame.Party == nil || len(newGame.Party) != 0 {
			t.Errorf("seated %v", newGame.Party)
		}
	}
}

// TestReadFailsOnAFileThatIsNotJsonNamingIt covers a broken System.json and a broken Actors.json.
func TestReadFailsOnAFileThatIsNotJsonNamingIt(t *testing.T) {
	for _, file := range []string{"System.json", "Actors.json"} {
		t.Run(file, func(t *testing.T) {
			// Arrange.
			root := t.TempDir()
			writeDataFile(t, root, "System.json", `{"partyMembers":[1]}`)
			writeDataFile(t, root, "Actors.json", `[null,{"id":1}]`)
			writeDataFile(t, root, file, "{not json")

			// Act.
			_, err := Read(root)

			// Assert.
			if err == nil || strings.HasPrefix(err.Error(), "data/"+file+": ") == false {
				t.Errorf("failed with %v", err)
			}
		})
	}
}

// TestReadFailsOnAFileItCannotRead covers a file that exists but cannot be read: a folder where it should
// be.
func TestReadFailsOnAFileItCannotRead(t *testing.T) {
	// Arrange.
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "data", "System.json"), 0755); err != nil {
		t.Fatal(err)
	}

	// Act.
	_, err := Read(root)

	// Assert.
	if err == nil {
		t.Error("read a folder as System.json")
	}
}

// TestReadAcrossTheRealProject reads the game's own new game: Jerald and Rupert.
//
// It runs against the project JMZ_PROJECT_ROOT names, and fails when that names no project, or against
// the sibling checkout when the variable is unset; see gametest.
func TestReadAcrossTheRealProject(t *testing.T) {
	// Arrange.
	root := filepath.Dir(gametest.DataDir(t))

	// Act.
	newGame, err := Read(root)

	// Assert.
	if err != nil {
		t.Fatal(err)
	}
	if reflect.DeepEqual(newGame.Party, []int{1, 2}) == false {
		t.Errorf("seated %v", newGame.Party)
	}
}
