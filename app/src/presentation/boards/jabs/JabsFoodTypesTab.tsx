import { type ChangeEvent, useRef, useState } from 'react';
import {
  Grid,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
} from '@mui/material';
import { DoubleArrow, LocalDining, Restaurant } from '@mui/icons-material';
import KeyTextField from '@components/core/KeyTextField.tsx';
import { BoardEmptyState } from '@presentation/components/board/BoardEmptyState.tsx';
import { BoardNotice } from '@presentation/components/board/BoardNotice.tsx';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { RowToolsBar, SELF_DRAWN_ROWS_STYLE } from '@presentation/components/board/RowToolsBar.tsx';
import { RowToolsMenu } from '@presentation/components/board/RowToolsMenu.tsx';
import { dragRowSx, RowGrip } from '@presentation/components/board/RowGrip.tsx';
import { IconIndexField } from '@presentation/components/icons/IconIndexField.tsx';
import { useJabs } from '@presentation/context/resources/jabs.context.tsx';
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import { useRowDrag } from '@presentation/hooks/useRowDrag.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import type { JabsFoodTypeDefinition } from '@core/domain/valueObjects/jabs-config.ts';
import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';import { keyedByLetterKey, RowIdentities } from '@services/rows/RowIdentity.ts';

/**
 * How the list tools know a food group: by its key, which holds letters alone, so every key they mint does too.
 */
const FOOD_GROUP_IDENTITY = keyedByLetterKey<JabsFoodTypeDefinition>();

/**
 * The content of a brand-new food group, before the list tools give it its key.
 * @returns {JabsFoodTypeDefinition} The group.
 */
const buildEmptyFoodGroup = (): JabsFoodTypeDefinition =>
{
  return {
    key: '',
    name: '',
    iconIndex: 0,
  };
};

/**
 * The food groups a consumable can belong to.
 *
 * Eating binds the party to one group's run of states, and only one runs at a time. The keys here are the same ones
 * the chain states are tagged with, so this list is the vocabulary the item board offers rather than a second
 * opinion about what the groups are - rename a key here and the states it refers to will no longer be found.
 */
const JabsFoodTypesTab = () =>
{
  const {
    jabsConfig,
    setConfig,
  } = useJabs();

  const [ selectedIndex, setSelectedIndex ] = useState<number>(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();

  const foodTypes = jabsConfig?.foodTypes ?? [];
  const selectedType = foodTypes[ selectedIndex ] ?? null;

  /**
   * Rewrites the groups through an updater run against the config as it stands, leaving every other block of the
   * config untouched.
   * @param {(current: JabsFoodTypeDefinition[]) => JabsFoodTypeDefinition[]} update Builds the new groups.
   */
  const changeFoodTypes = (update: (current: JabsFoodTypeDefinition[]) => JabsFoodTypeDefinition[]) =>
  {
    setConfig(prev =>
    {
      // spread rather than naming the blocks: listing them by hand is what silently drops any block added later.
      const base = prev ?? jabsConfig!;

      return {
        ...base,
        foodTypes: update(base.foodTypes ?? []),
      };
    });
  };

  // add, clone, delete, move, copy and paste food groups; their keys are minted in letters, so they read as typed.
  const rowTools = useListRows<JabsFoodTypeDefinition, JabsFoodTypeDefinition>({
    listId: `${ConfigFilenames.Jabs}#foodTypes`,
    listLabel: 'Food groups',
    identity: FOOD_GROUP_IDENTITY,
    rows: foodTypes,
    edit: changeFoodTypes,
    toRow: (type) => type,
    fromRow: (row) => row,
    blankRow: buildEmptyFoodGroup,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: CLEAN_KEY_LISTS.foodGroups.seed,
  });
  const drag = useRowDrag({
    rowTools,
    rowCount: foodTypes.length,
    listElement: () => listWrapperRef.current,
  });

  /**
   * Applies a partial change to the selected group.
   * @param {Partial<JabsFoodTypeDefinition>} patch The fields that changed.
   */
  const patchSelected = (patch: Partial<JabsFoodTypeDefinition>) =>
  {
    if (selectedType === null)
    {
      return;
    }

    changeFoodTypes(current => current.map((type, index) => index === selectedIndex
      ? {
        ...type,
        ...patch,
      }
      : type));
  };

  /**
   * Updates the display name shown wherever this group is offered.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelected({ name: event.target.value });
  };

  /**
   * Updates the icon shown beside this group.
   * @param {number} value The chosen icon index.
   */
  const handleIconIndexOnChangeEvent = (value: number) =>
  {
    patchSelected({ iconIndex: value });
  };

  /**
   * Picks the marker for one group row: the shown group, another row of a Shift-click run, or any other row.
   * @param {number} index The row.
   * @returns {React.JSX.Element} The marker.
   */
  const renderListIcon = (index: number) =>
  {
    // mark the group the editor is showing.
    if (selectedIndex === index)
    {
      return <Restaurant color={'secondary'}/>;
    }

    // mark the other rows of a run, which a copy takes along with it, the way every list marks them.
    if (rowTools.isSelected(index))
    {
      return <DoubleArrow/>;
    }

    return <LocalDining color={'info'}/>;
  };

  return (
    <Grid container rowSpacing={2} columnSpacing={2} sx={{ height: '100%', p: 2 }}>
      <Grid size={4}>
        <BoardSectionCard title={'Food Groups'} density={'compact'}>
          <div
            ref={listWrapperRef}
            tabIndex={0}
            role={'listbox'}
            onKeyDown={rowTools.onListKeyDown}
            style={{ ...SELF_DRAWN_ROWS_STYLE, cursor: 'context-menu' }}
          >
            <List dense>
              {foodTypes.map((type, index) => (
                <ListItem key={index} dense disableGutters data-row-index={index}>
                  <ListItemButton
                    selected={rowTools.isSelected(index)}
                    onMouseDown={(event) =>
                    {
                      // keep keyboard focus on the list, so Del, the arrows and the copy keys keep working.
                      event.preventDefault();
                    }}
                    onClick={(event) => rowTools.onRowClick(index, event)}
                    onContextMenu={(event) => rowTools.onRowContextMenu(index, event)}
                    sx={dragRowSx(drag, index, foodTypes.length)}
                  >
                    <RowGrip {...drag.gripProps(index)}/>
                    <ListItemIcon>
                      {renderListIcon(index)}
                    </ListItemIcon>
                    <ListItemText primary={type.name.length > 0
                      ? type.name
                      : '(unnamed)'}/>
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </div>
          <RowToolsMenu {...rowTools.menu}/>
          <RowToolsBar {...rowTools.bar}/>
        </BoardSectionCard>
      </Grid>

      <Grid size={8}>
        {selectedType !== null
          ? (
            <BoardSectionCard title={'Food Group'}>
              <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
                <Grid size={6}>
                  {/*
                    the tag carries letters only, so anything else is refused as it is typed rather than written and
                    then read back by the game as a shorter key than was intended.
                  */}
                  <KeyTextField
                    value={selectedType.key}
                    onChange={(key) => patchSelected({ key })}
                    normalize={CLEAN_KEY_LISTS.foodGroups.normalize}
                    takenKeys={RowIdentities.otherKeys(FOOD_GROUP_IDENTITY, foodTypes, selectedIndex)}
                    helperText={'Must match the key on this group\'s states.'}
                  />
                </Grid>

                <Grid size={6}>
                  <TextField
                    variant={'outlined'}
                    label={'Name'}
                    value={selectedType.name}
                    onChange={handleNameOnChangeEvent}
                    size={'small'}
                    fullWidth
                  />
                </Grid>

                <Grid size={12}>
                  <IconIndexField
                    value={selectedType.iconIndex}
                    onChange={handleIconIndexOnChangeEvent}
                  />
                </Grid>
              </Grid>
            </BoardSectionCard>
          )
          : (
            <BoardEmptyState
              icon={<LocalDining sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
              message={'Select a food group from the list, or add one with the button under it.'}
            />
          )}
      </Grid>
      <BoardNotice notice={notice} onClose={close}/>
    </Grid>
  );
};

export default JabsFoodTypesTab;
