import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Chip,
  FormControl,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import KeyTextField from "@components/core/KeyTextField.tsx";
import EditorBoardSplitLayout from "@presentation/components/board/EditorBoardSplitLayout.tsx";
import { BoardNotice } from "@presentation/components/board/BoardNotice.tsx";
import { BoardSectionCard } from "@presentation/components/board/BoardSectionCard.tsx";
import {
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
  VirtualizedSidebarList,
  VirtualizedSidebarListRegion,
} from "@presentation/components/board/VirtualizedSidebarList.tsx";
import type { VirtualizedSidebarRow } from "@presentation/components/board/VirtualizedSidebarList.tsx";
import { useBoardNotice } from "@presentation/hooks/useBoardNotice.ts";
import { useListRows } from "@presentation/hooks/useListRows.ts";
import { useJabs } from "@presentation/context/resources/jabs.context.tsx";
import ConfigFilenames from "@core/enums/ConfigFilenames.ts";
import type { JabsTeamDefinition } from "@core/domain/valueObjects/jabs-config.ts";
import type { KeyedIdentity } from "@services/rows/RowIdentity.ts";
import { RowKeys } from "@services/rows/RowKeys.ts";

const normalizeTeams = (teams: JabsTeamDefinition[]) =>
{
  return (teams ?? [])
    .map(t => ({
      id: Number(t.id),
      key: t.key ?? "",
      name: t.name ?? "",
      opposes: Array.isArray(t.opposes)
        ? t.opposes.map(Number)
        : [],
    }))
    .filter(t => Number.isFinite(t.id));
};

const displayTeamLabel = (team: JabsTeamDefinition) =>
{
  const key = team.key?.trim();
  const name = team.name?.trim();

  if (name)
  {
    return `${name} (${team.id})`;
  }

  if (key)
  {
    return `${key} (${team.id})`;
  }

  return `team ${team.id}`;
};

/**
 * How the list tools know a team: by its numeric id, which enemies and events name it by. A new team, or a clone,
 * takes the highest id plus one, so no id is ever reused while the team holding it still exists.
 */
const TEAM_IDENTITY: KeyedIdentity<JabsTeamDefinition> = {
  kind: "keyed",
  keyOf: (team) => team.id,
  withKey: (team, key) => ({ ...team, id: Number(key) }),
  mintKey: (_seed, taken) => RowKeys.nextNumber(taken),
};

/**
 * The content of a brand-new team, before the list tools give it its id: no key, no name, and no enemies.
 * @returns {JabsTeamDefinition} The team.
 */
const createBlankTeam = (): JabsTeamDefinition =>
{
  return {
    id: 0,
    key: "",
    name: "",
    opposes: [],
  };
};

/**
 * Teams editor sub-tab for the JABS config board: the list of teams beside a detail form with id / key / name /
 * opposes. All state lives in the {@link useJabs} composite config context, so saving is owned by the outer
 * {@code JabsConfigBoard} and persists the whole config root in one shot.
 */
const JabsTeamsTab = () =>
{
  const {
    jabsConfig,
    setConfig,
  } = useJabs();
  const { notice, notify, close } = useBoardNotice();
  const listWrapperRef = useRef<HTMLDivElement | null>(null);

  const teams = useMemo(() =>
  {
    return normalizeTeams(jabsConfig?.teams ?? []);
  }, [ jabsConfig ]);

  const teamIds = useMemo(() =>
  {
    return teams
      .map(t => t.id)
      .sort((a, b) => a - b);
  }, [ teams ]);

  const [ selectedTeamIndex, setSelectedTeamIndex ] = useState(0);

  const selectedTeam = useMemo(() =>
  {
    return teams[ selectedTeamIndex ] ?? null;
  }, [ teams, selectedTeamIndex ]);

  useEffect(() =>
  {
    if (teams.length === 0)
    {
      return;
    }

    const idx = Math.min(Math.max(0, selectedTeamIndex), teams.length - 1);
    if (idx !== selectedTeamIndex)
    {
      setSelectedTeamIndex(idx);
    }
  }, [ teams, selectedTeamIndex ]);

  /**
   * Rewrites the teams through an updater run against the config as it stands, leaving every other block of the
   * file exactly as loaded.
   * @param {(current: JabsTeamDefinition[]) => JabsTeamDefinition[]} update Builds the new teams from the current ones.
   */
  const changeTeams = (update: (current: JabsTeamDefinition[]) => JabsTeamDefinition[]) =>
  {
    setConfig(prev =>
    {
      // spread the loaded config rather than naming its blocks: listing them by hand means this silently drops any
      // block added to the file later. prev is only null if a write lands before the file has loaded.
      const source = prev ?? jabsConfig!;

      return {
        ...source,
        teams: update(normalizeTeams(source.teams ?? [])),
      };
    });
  };

  const updateTeam = (next: JabsTeamDefinition) =>
  {
    changeTeams(current => current.map((t, idx) => (idx === selectedTeamIndex ? next : t)));
  };

  // add, clone, delete, move, copy and paste teams, with the selected team kept in the address bar.
  const rowTools = useListRows<JabsTeamDefinition, JabsTeamDefinition>({
    listId: `${ConfigFilenames.Jabs}#teams`,
    listLabel: "JABS teams",
    identity: TEAM_IDENTITY,
    rows: teams,
    edit: changeTeams,
    toRow: (team) => team,
    fromRow: (row) => row,
    blankRow: createBlankTeam,
    selectedIndex: selectedTeamIndex,
    onSelectIndex: setSelectedTeamIndex,
    listWrapperRef,
    notify,
    urlParam: "teamId",
  });

  // a team's key is optional and only for tooling, so it is checked against the other teams' keys, not their ids.
  const otherTeamKeys = new Set(teams
    .filter((_team, index) => index !== selectedTeamIndex)
    .map(team => team.key ?? ""));

  /**
   * Resolves one sidebar row: the team's name or key with its id, and whom it opposes on hover.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow} The row.
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const team = teams[ index ];
    if (team === undefined)
    {
      return { type: "spacer" };
    }

    return {
      type: "item",
      label: displayTeamLabel(team),
      title: team.opposes?.length
        ? `opposes: ${team.opposes.join(", ")}`
        : "opposes: (none)",
    };
  };

  return (
    <EditorBoardSplitLayout
      sidebarColumnWidth={"360px"}
      sidebar={
        <VirtualizedSidebarListRegion>
          <VirtualizedSidebarList
            itemCount={teams.length}
            itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
            listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
            labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
            selectedIndex={selectedTeamIndex}
            getRow={getRow}
            onSelectIndex={setSelectedTeamIndex}
            listWrapperRef={listWrapperRef}
            fillContainer
            searchable
            searchLabel={"Search teams"}
            rowTools={rowTools}
          />
        </VirtualizedSidebarListRegion>
      }
    >
      <Box sx={{ p: 2, height: "100%", overflow: "auto" }}>
        <Stack spacing={3} sx={{ maxWidth: 720, mx: "auto" }}>
          <Typography variant={"h4"} color={"primary"}>
            JABS Teams
          </Typography>

          <Typography variant={"body2"} color={"text.secondary"}>
            Per-team faction definitions. Each battler is assigned a team; teams listed under{" "}
            <strong>Opposes</strong> will actively attack each other on the field.
          </Typography>

          {selectedTeam
            ? (
              <BoardSectionCard title={"Team details"} subtitle={"Properties for the selected team."}>
                <Stack spacing={2}>
                  <TextField
                    label={"Team Id"}
                    type={"number"}
                    value={selectedTeam.id}
                    disabled={true}
                    helperText={"Team ids are referenced by enemies/events. Delete + re-add to renumber."}
                  />

                  <KeyTextField
                    value={selectedTeam.key ?? ""}
                    onChange={value => updateTeam({
                      ...selectedTeam,
                      key: value,
                    })}
                    takenKeys={otherTeamKeys}
                  />

                  <TextField
                    label={"Name"}
                    value={selectedTeam.name ?? ""}
                    onChange={e => updateTeam({
                      ...selectedTeam,
                      name: e.target.value,
                    })}
                  />

                  <FormControl>
                    <InputLabel id={"jabs-opposes-label"}>Opposes</InputLabel>
                    <Select
                      labelId={"jabs-opposes-label"}
                      multiple={true}
                      value={selectedTeam.opposes ?? []}
                      input={<OutlinedInput label={"Opposes"}/>}
                      renderValue={(selected) =>
                      {
                        const ids = selected as number[];
                        if (ids.length === 0)
                        {
                          return "(none)";
                        }

                        return (
                          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                            {ids.map(id =>
                            {
                              const t = teams.find(x => x.id === id);
                              return <Chip key={id} label={t ? displayTeamLabel(t) : String(id)}/>;
                            })}
                          </Box>
                        );
                      }}
                      onChange={e =>
                      {
                        const next = e.target.value as number[];
                        updateTeam({
                          ...selectedTeam,
                          opposes: next,
                        });
                      }}
                    >
                      {teamIds
                        .filter(id => id !== selectedTeam.id)
                        .map(id =>
                        {
                          const team = teams.find(t => t.id === id)!;
                          return (
                            <MenuItem key={id} value={id}>
                              <ListItemText primary={displayTeamLabel(team)}/>
                            </MenuItem>
                          );
                        })}
                    </Select>
                  </FormControl>
                </Stack>
            </BoardSectionCard>
            )
            : (
              <Typography color={"text.secondary"}>
                No teams found.
              </Typography>
            )}
        </Stack>
      </Box>
      <BoardNotice notice={notice} onClose={close}/>
    </EditorBoardSplitLayout>
  );
};

export default JabsTeamsTab;
