import { useRef } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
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

type Family = Sdp.PanelFamily;
type Subgroup = Sdp.PanelSubgroup;

type SdpFamiliesSectionProps = {
  families: Family[];
  subgroups: Subgroup[];
  selectedIndex: number;

  /**
   * Shows a family, or nothing at all for -1, which is what an emptied list gets.
   */
  onSelectIndex: (index: number) => void;

  /**
   * Called with the full replacement list whenever a field of a family changes.
   */
  onChange: (updated: Family[]) => void;

  /**
   * Rewrites the families through an updater run against the list as it stands; the list tools write this way.
   */
  onEdit: (update: (current: Family[]) => Family[]) => void;
};

/**
 * How the list tools know a family: by its key.
 */
const FAMILY_IDENTITY = keyedByKey<Family>();

const createBlankFamily = (index: number): Family =>
{
  return {
    key: `family_${index}`,
    name: `New Family #${index}`,
    iconIndex: -1,
    description: "",
    subgroupKeys: [],
  };
};

const SdpFamiliesSection = ({
  families,
  subgroups,
  selectedIndex,
  onSelectIndex,
  onChange,
  onEdit,
}: SdpFamiliesSectionProps) =>
{
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();

  // -1 is an emptied list, which shows nothing; reading it with at() would show the last family instead.
  const selectedFamily = selectedIndex < 0
    ? null
    : families[ selectedIndex ] ?? null;

  // add, clone, delete, move, copy and paste families. a clone is named "(copy)" so it reads apart from its source,
  // and its subgroups are its own copy.
  const rowTools = useListRows<Family, Family>({
    listId: `${ConfigFilenames.Sdps}#families`,
    listLabel: "SDP families",
    identity: FAMILY_IDENTITY,
    rows: families,
    edit: onEdit,
    toRow: (family) => family,
    fromRow: (row) => row,
    blankRow: () => createBlankFamily(families.length),
    selectedIndex,
    onSelectIndex,
    listWrapperRef,
    notify,
    addSeed: "newFamily",
    prepareClone: (copy) => ({ ...copy, name: `${copy.name} (copy)` }),
  });
  const drag = useRowDrag({
    rowTools,
    rowCount: families.length,
    listElement: () => listWrapperRef.current,
  });
  const assignedSubgroupKeys = new Set(
    families.flatMap(family => family.subgroupKeys)
  );

  const applyFamilies = (updated: Family[]) =>
  {
    onChange(updated);
  };

  const updateSelected = (patch: Partial<Family>) =>
  {
    if (selectedFamily === null)
    {
      return;
    }

    applyFamilies(families.with(selectedIndex, {
      ...selectedFamily,
      ...patch,
    }));
  };

  const subgroupOptionsForSelectedFamily = subgroups.filter(subgroup =>
  {
    if (selectedFamily === null)
    {
      return false;
    }

    if (selectedFamily.subgroupKeys.includes(subgroup.key))
    {
      return true;
    }

    return assignedSubgroupKeys.has(subgroup.key) === false;
  });

  const selectedSubgroups = selectedFamily === null
    ? []
    : subgroups.filter(subgroup => selectedFamily.subgroupKeys.includes(subgroup.key));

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
            {families.map((family, index) => (
              <Stack
                key={`${family.key}-${index}`}
                data-row-index={index}
                direction={"row"}
                alignItems={"center"}
                sx={dragRowSx(drag, index, families.length)}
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
                  [{family.key}] {family.name}
                </Button>
              </Stack>
            ))}
          </Stack>
        </div>
        <RowToolsMenu {...rowTools.menu}/>
        <RowToolsBar {...rowTools.bar}/>
      </Grid>
      <Grid size={8}>
        {selectedFamily === null
          ? (
            <Typography>
              Add a family to group subgroups for the in-game SDP family strip.
            </Typography>
          )
          : (
            <BoardSectionCard title={"Family Identity"}>
              <Stack spacing={1.5}>
                <Grid container spacing={1.5}>
                  <Grid size={4}>
                    <KeyTextField
                      value={selectedFamily.key}
                      onChange={(value) => updateSelected({ key: value })}
                      takenKeys={RowIdentities.otherKeys(FAMILY_IDENTITY, families, selectedIndex)}
                    />
                  </Grid>
                  <Grid size={8}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Name"}
                      value={selectedFamily.name}
                      onChange={(event) => updateSelected({ name: event.target.value })}
                    />
                  </Grid>
                  <Grid size={4}>
                    <IconIndexField
                      value={selectedFamily.iconIndex}
                      onChange={(value) => updateSelected({ iconIndex: value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <TextField
                      fullWidth
                      size={"small"}
                      label={"Description"}
                      multiline
                      rows={3}
                      value={selectedFamily.description}
                      onChange={(event) => updateSelected({ description: event.target.value })}
                    />
                  </Grid>
                  <Grid size={12}>
                    <Autocomplete
                      multiple
                      disableCloseOnSelect
                      options={subgroupOptionsForSelectedFamily}
                      value={selectedSubgroups}
                      getOptionLabel={(subgroup) =>
                        subgroup.name
                          ? `[${subgroup.key}] ${subgroup.name}`
                          : subgroup.key}
                      isOptionEqualToValue={(left, right) => left.key === right.key}
                      onChange={(_, value) =>
                        updateSelected({ subgroupKeys: value.map(subgroup => subgroup.key) })}
                      renderTags={(value, getTagProps) =>
                        value.map((subgroup, index) =>
                        {
                          const { key, ...tagProps } = getTagProps({ index });
                          return (
                            <Chip
                              key={key}
                              label={subgroup.key}
                              size={"small"}
                              {...tagProps}
                            />
                          );
                        })}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          size={"small"}
                          label={"Subgroups in this family"}
                          placeholder={"Pick subgroups"}
                        />
                      )}
                    />
                  </Grid>
                </Grid>
                <Box>
                  <Typography variant={"caption"} color={"text.secondary"}>
                    Panels reference subgroups via mastery.subgroupKey; family membership is derived here.
                    A subgroup may belong to only one family.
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

export default SdpFamiliesSection;