import { useRef } from "react";
import {
  Box,
  Button,
  Grid,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import KeyTextField from '../../../components/core/KeyTextField.tsx';
import { BoardNotice } from "@presentation/components/board/BoardNotice.tsx";
import { BoardSectionCard } from "@presentation/components/board/BoardSectionCard.tsx";
import { RowToolsBar, SELF_DRAWN_ROWS_STYLE } from "@presentation/components/board/RowToolsBar.tsx";
import { RowToolsMenu } from "@presentation/components/board/RowToolsMenu.tsx";
import { dragRowSx, RowGrip } from "@presentation/components/board/RowGrip.tsx";
import { IconIndexField } from "@presentation/components/icons/IconIndexField.tsx";
import { useBoardNotice } from "@presentation/hooks/useBoardNotice.ts";
import { useListRows } from "@presentation/hooks/useListRows.ts";
import { useRowDrag } from "@presentation/hooks/useRowDrag.ts";
import ConfigFilenames from "@core/enums/ConfigFilenames.ts";import { keyedByKey, RowIdentities } from "@services/rows/RowIdentity.ts";
import { emptyMasteryProse } from "@services/sdp/sdpPanelShape";

type Subgroup = Sdp.PanelSubgroup;

type SdpSubgroupsSectionProps = {
  subgroups: Subgroup[];
  selectedIndex: number;

  /**
   * Shows a subgroup, or nothing at all for -1, which is what an emptied list gets.
   */
  onSelectIndex: (index: number) => void;

  /**
   * Called with the full replacement list whenever a field of a subgroup changes.
   */
  onChange: (updated: Subgroup[]) => void;

  /**
   * Rewrites the subgroups through an updater run against the list as it stands; the list tools write this way.
   */
  onEdit: (update: (current: Subgroup[]) => Subgroup[]) => void;
};

/**
 * How the list tools know a subgroup: by its key, which panels name it by.
 */
const SUBGROUP_IDENTITY = keyedByKey<Subgroup>();

const createBlankSubgroup = (index: number): Subgroup =>
{
  return {
    key: `subgroup_${index}`,
    name: `New Subgroup #${index}`,
    iconIndex: -1,
    description: "",
    prose: emptyMasteryProse(),
  };
};

const SdpSubgroupsSection = ({
  subgroups,
  selectedIndex,
  onSelectIndex,
  onChange,
  onEdit,
}: SdpSubgroupsSectionProps) =>
{
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();

  // -1 is an emptied list, which shows nothing; reading it with at() would show the last subgroup instead.
  const selectedSubgroup = selectedIndex < 0
    ? null
    : subgroups[ selectedIndex ] ?? null;

  // add, clone, delete, move, copy and paste subgroups. a clone is named "(copy)" so it reads apart from its source.
  const rowTools = useListRows<Subgroup, Subgroup>({
    listId: `${ConfigFilenames.Sdps}#subgroups`,
    listLabel: "SDP subgroups",
    identity: SUBGROUP_IDENTITY,
    rows: subgroups,
    edit: onEdit,
    toRow: (subgroup) => subgroup,
    fromRow: (row) => row,
    blankRow: () => createBlankSubgroup(subgroups.length),
    selectedIndex,
    onSelectIndex,
    listWrapperRef,
    notify,
    addSeed: "newSubgroup",
    prepareClone: (copy) => ({ ...copy, name: `${copy.name} (copy)` }),
  });
  const drag = useRowDrag({
    rowTools,
    rowCount: subgroups.length,
    listElement: () => listWrapperRef.current,
  });

  const applySubgroups = (updated: Subgroup[]) =>
  {
    onChange(updated);
  };

  const updateSelected = (patch: Partial<Subgroup>) =>
  {
    if (selectedSubgroup === null)
    {
      return;
    }

    applySubgroups(subgroups.with(selectedIndex, {
      ...selectedSubgroup,
      ...patch,
    }));
  };

  const updateProse = (patch: Partial<Sdp.MasteryProse>) =>
  {
    if (selectedSubgroup === null)
    {
      return;
    }

    updateSelected({
      prose: {
        ...selectedSubgroup.prose,
        ...patch,
      },
    });
  };

  return (
    <Grid container columnSpacing={2}>
      <Grid size={4}>
        <div
          ref={listWrapperRef}
          tabIndex={0}
          role={"listbox"}
          onKeyDown={rowTools.onListKeyDown}
          style={SELF_DRAWN_ROWS_STYLE}
        >
          <Stack spacing={1}>
            {subgroups.map((subgroup, index) => (
              <Stack
                key={`${subgroup.key}-${index}`}
                data-row-index={index}
                direction={"row"}
                alignItems={"center"}
                sx={dragRowSx(drag, index, subgroups.length)}
              >
                <RowGrip {...drag.gripProps(index)}/>
                <Button
                  fullWidth
                  variant={rowTools.isSelected(index) ? "contained" : "outlined"}
                  onMouseDown={(event) =>
                  {
                    // keep keyboard focus on the list, so Del, the arrows and the copy keys keep working.
                    event.preventDefault();
                  }}
                  onClick={(event) => rowTools.onRowClick(index, event)}
                  onContextMenu={(event) => rowTools.onRowContextMenu(index, event)}
                  sx={{ justifyContent: "flex-start" }}
                >
                  [{subgroup.key}] {subgroup.name}
                </Button>
              </Stack>
            ))}
          </Stack>
        </div>
        <RowToolsMenu {...rowTools.menu}/>
        <RowToolsBar {...rowTools.bar}/>
      </Grid>
      <Grid size={8}>
        {selectedSubgroup === null
          ? (
            <Typography>
              Add a subgroup to prototype mastery suites (for example Ghosty tiers).
            </Typography>
          )
          : (
            <BoardSectionCard title={"Subgroup Identity"}>
              <Stack spacing={1.5}>
                <Grid container spacing={1.5}>
                  <Grid size={4}>
                    <KeyTextField
                      value={selectedSubgroup.key}
                      onChange={(value) => updateSelected({ key: value })}
                      takenKeys={RowIdentities.otherKeys(SUBGROUP_IDENTITY, subgroups, selectedIndex)}
                    />
                  </Grid>
                  <Grid size={8}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Name"}
                      value={selectedSubgroup.name}
                      onChange={(event) => updateSelected({ name: event.target.value })}
                    />
                  </Grid>
                  <Grid size={4}>
                    <IconIndexField
                      value={selectedSubgroup.iconIndex}
                      onChange={(value) => updateSelected({ iconIndex: value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Description"}
                      multiline
                      rows={4}
                      value={selectedSubgroup.description}
                      onChange={(event) => updateSelected({ description: event.target.value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <Typography variant={"subtitle2"} sx={{ mt: 1 }}>
                      Mastery prose
                    </Typography>
                    <Typography variant={"caption"} color={"text.secondary"}>
                      What the player reads on the SDP screen before buying the strip. One template
                      per act, not per tier. Tokens resolve against live data at draw time, so
                      rebalancing a number never leaves the sentence wrong: {"{p.def}"} reads a
                      parameter on the mastery state, {"{d.atk}"} reads one on the payload it
                      applies, {"{s.radius}"} is derived, and {"{v.cdr}"} is a raw tag value. Leave
                      an act blank to reuse a neighbouring one.
                    </Typography>
                  </Grid>
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Beginning (tiers 1-3)"}
                      multiline
                      rows={2}
                      value={selectedSubgroup.prose.beginning}
                      onChange={(event) => updateProse({ beginning: event.target.value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Middle (tiers 4-9)"}
                      multiline
                      rows={2}
                      value={selectedSubgroup.prose.middle}
                      onChange={(event) => updateProse({ middle: event.target.value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"End (tier 10 capstone)"}
                      multiline
                      rows={2}
                      value={selectedSubgroup.prose.end}
                      onChange={(event) => updateProse({ end: event.target.value })}
                    />
                  </Grid>
                </Grid>
                <Box>
                  <Typography variant={"caption"} color={"text.secondary"}>
                    Panels reference this key via mastery.subgroupKey. Each tier in the subgroup
                    needs a unique subgroupTier and a wrapper masterySkillId.
                  </Typography>
                </Box>
              </Stack>
            </BoardSectionCard>
          )}
      </Grid>
      <BoardNotice notice={notice} onClose={close}/>
    </Grid>
  );
};

export default SdpSubgroupsSection;
