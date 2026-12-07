import { type ChangeEvent, useRef, useState } from 'react';
import { Box, Grid, TextField } from '@mui/material';
import { LocalDining } from '@mui/icons-material';
import KeyTextField from '@components/core/KeyTextField.tsx';
import { BoardEmptyState } from '@presentation/components/board/BoardEmptyState.tsx';
import { BoardNotice } from '@presentation/components/board/BoardNotice.tsx';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import {
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
  VirtualizedSidebarList,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import type { VirtualizedSidebarRow } from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { IconIndexField } from '@presentation/components/icons/IconIndexField.tsx';
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';

import IngredientType = Crafting.IngredientType;

/**
 * The properties required to author the ingredient type vocabulary.
 */
type IngredientTypesTabProps = {
  /** The types as they currently stand. */
  types: IngredientType[];
  /** Called with the full replacement list whenever a field of a type changes. */
  onChange: (updated: IngredientType[]) => void;
  /** Rewrites the types through an updater run against the list as it stands; the list tools write this way. */
  onEdit: (update: (current: IngredientType[]) => IngredientType[]) => void;
};

/**
 * How the list tools know a type: by its key.
 */
const TYPE_IDENTITY = keyedByKey<IngredientType>();

/**
 * Builds a blank type, ready to be named.
 * @returns {IngredientType} An empty type row.
 */
const buildEmptyType = (): IngredientType =>
{
  return {
    key: '',
    name: '',
    iconIndex: 0,
    description: '',
  };
};

/**
 * The vocabulary of ingredient types that items, weapons, and armors can count as, and that recipe slots can ask
 * for.
 *
 * Everything else in the editor reads its choices from this list, so a type only exists once it is defined here.
 * The list is deliberately flat: an ingredient carries whatever combination of types makes sense for it, and a
 * recipe slot accepts anything carrying all the types it asks for.
 * @param {IngredientTypesTabProps} props The types and the change handlers.
 */
const IngredientTypesTab = ({ types, onChange, onEdit }: IngredientTypesTabProps) =>
{
  //region state
  const [ selectedIndex, setSelectedIndex ] = useState<number>(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();
  //endregion state

  // the selection is held as an index so that adding and removing rows keeps the cursor somewhere sensible.
  const selectedType = types[ selectedIndex ] ?? null;

  // add, clone, delete, move, copy and paste types; a new type's key is minted clean, so it reads as typed.
  const rowTools = useListRows<IngredientType, IngredientType>({
    listId: `${ConfigFilenames.Crafting}#ingredientTypes`,
    listLabel: 'Ingredient types',
    identity: TYPE_IDENTITY,
    rows: types,
    edit: onEdit,
    toRow: (type) => type,
    fromRow: (row) => row,
    blankRow: buildEmptyType,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: CLEAN_KEY_LISTS.ingredientTypes.seed,
  });

  //region updates
  /**
   * Applies a partial change to the selected type.
   * @param {Partial<IngredientType>} patch The fields that changed.
   */
  const patchSelectedType = (patch: Partial<IngredientType>) =>
  {
    if (selectedType === null)
    {
      return;
    }

    const updated = [ ...types ];
    updated[ selectedIndex ] = {
      ...selectedType,
      ...patch,
    };

    onChange(updated);
  };

  /**
   * Updates the display name shown wherever this type is offered.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedType({ name: event.target.value });
  };

  /**
   * Updates the icon shown beside this type.
   * @param {number} value The chosen icon index.
   */
  const handleIconIndexOnChangeEvent = (value: number) =>
  {
    patchSelectedType({ iconIndex: value });
  };

  /**
   * Updates the note describing what belongs in this type.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleDescriptionOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedType({ description: event.target.value });
  };
  //endregion updates

  //region render
  /**
   * Resolves one row of the type list, with the type's own icon.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow} The row.
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const type = types[ index ];
    if (type === undefined)
    {
      return { type: 'spacer' };
    }

    // an unnamed row still needs to be findable, or a type with its key cleared looks like it never arrived.
    const label = type.key.length > 0
      ? `${type.key}: ${type.name}`
      : '(unnamed)';

    return {
      type: 'item',
      label,
      iconIndex: type.iconIndex,
    };
  };
  //endregion render

  return <>
    <Grid container rowSpacing={2} columnSpacing={2} sx={{ height: '100%' }}>
      <Grid size={4}>
        <BoardSectionCard title={'Ingredient Types'} density={'compact'}>
          {/*
            the list scrolls inside itself rather than growing the page. a vocabulary runs to dozens of entries, and
            an unbounded list pushes the editor below the fold - so picking something near the bottom meant scrolling
            back up to see what you had picked.
          */}
          <Box sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
            <VirtualizedSidebarList
              itemCount={types.length}
              itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
              listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
              labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
              selectedIndex={selectedIndex}
              getRow={getRow}
              onSelectIndex={setSelectedIndex}
              listWrapperRef={listWrapperRef}
              fillContainer
              searchable
              searchLabel={'Search types'}
              rowTools={rowTools}
            />
          </Box>
        </BoardSectionCard>
      </Grid>

      {/* pinned so the editor stays in view no matter how far down the list the selection is. */}
      <Grid
        size={8}
        sx={{
          position: 'sticky',
          top: 0,
          alignSelf: 'flex-start',
        }}
      >
        {selectedType !== null
          ? (
            <BoardSectionCard title={'Ingredient Type'}>
              <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
                <Grid size={6}>
                  {/*
                    the tag can only carry letters, digits, and underscores, so anything else is refused as it is
                    typed rather than accepted here and silently ignored by the game later.
                  */}
                  <KeyTextField
                    value={selectedType.key}
                    onChange={(key) => patchSelectedType({ key })}
                    normalize={CLEAN_KEY_LISTS.ingredientTypes.normalize}
                    takenKeys={RowIdentities.otherKeys(TYPE_IDENTITY, types, selectedIndex)}
                    helperText={'Letters, numbers, and underscores.'}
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
                    helperText={'Shown when a recipe asks for this type.'}
                  />
                </Grid>

                <Grid size={12}>
                  <IconIndexField
                    value={selectedType.iconIndex}
                    onChange={handleIconIndexOnChangeEvent}
                  />
                </Grid>

                <Grid size={12}>
                  <TextField
                    variant={'outlined'}
                    label={'Description'}
                    value={selectedType.description}
                    onChange={handleDescriptionOnChangeEvent}
                    size={'small'}
                    multiline
                    fullWidth
                    rows={4}
                    helperText={'What belongs in this type. For your reference while authoring.'}
                  />
                </Grid>
              </Grid>
            </BoardSectionCard>
          )
          : (
            <BoardEmptyState
              icon={<LocalDining sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
              message={'Select an ingredient type from the list, or add one with the button under it.'}
            />
          )}
      </Grid>
    </Grid>

    <BoardNotice notice={notice} onClose={close}/>
  </>;
};

export { IngredientTypesTab };
