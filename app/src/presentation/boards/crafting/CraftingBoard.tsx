import React, {
  ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Checkbox,
  Chip,
  FormControlLabel,
  Grid,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Construction,
  DonutLarge,
  DonutSmall,
  DoubleArrow,
  Lock,
  LockOpen,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import styled from 'styled-components';
import { FixedSizeList } from 'react-window';
import CraftingComponentList, {
  readDatabaseDescription,
  readDatabaseIconIndex,
} from './CraftingComponentList.tsx';
import { IngredientTypesTab } from './IngredientTypesTab.tsx';
import { ProfessionsTab } from './ProfessionsTab.tsx';

import { MuiSnackbarSeverity, MuiSnackbarVariant } from '@core/enums/MuiSnackbar.ts';
import CraftingComponentType from '@core/enums/CraftingComponentType.ts';
import CraftingListType from '@core/enums/CraftingListType.ts';
import { RPG_ArmorDomainModel } from '@core/domain/entities/RPG_ArmorDomainModel.ts';
import { RPG_ItemDomainModel } from '@core/domain/entities/RPG_ItemDomainModel.ts';
import { RPG_WeaponDomainModel } from '@core/domain/entities/RPG_WeaponDomainModel.ts';

import KeyTextField from '../../../components/core/KeyTextField.tsx';
import { BoardEmptyState } from '@presentation/components/board/BoardEmptyState.tsx';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { useBoardActions } from '@presentation/context/board-actions.context.tsx';
import { useCrafting } from '@presentation/context/resources/crafting.context.tsx';
import { useItems } from '@presentation/context/resources/items.context.tsx';
import { useWeapons } from '@presentation/context/resources/weapons.context.tsx';
import { useArmors } from '@presentation/context/resources/armors.context.tsx';
import { IconIndexField } from '@presentation/components/icons/IconIndexField.tsx';
import EditorBoardSplitLayout from '@presentation/components/board/EditorBoardSplitLayout.tsx';
import {
  VirtualizedSidebarList,
  virtualizedSidebarColumnWidth,
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import type { VirtualizedSidebarRow } from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { RowToolsBar, SELF_DRAWN_ROWS_STYLE } from '@presentation/components/board/RowToolsBar.tsx';
import { RowToolsMenu } from '@presentation/components/board/RowToolsMenu.tsx';
import { dragRowSx, RowGrip } from '@presentation/components/board/RowGrip.tsx';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import { useRowDrag } from '@presentation/hooks/useRowDrag.ts';
import { useRowRevisionEffect } from '@presentation/hooks/useRowRevisionEffect.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';import { RowSelector } from '@services/rows/RowSelector.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';
import Configuration = Crafting.Configuration;
import Recipe = Crafting.Recipe;
import Category = Crafting.Category;
import CraftingComponent = Crafting.CraftingComponent;

const EntryText = styled(ListItemText)`
  font-family: monospace;
`;

/**
 * How the list tools know a recipe, and a category: each by its key.
 */
const RECIPE_IDENTITY = keyedByKey<Recipe>();
const CATEGORY_IDENTITY = keyedByKey<Category>();

/**
 * The content of a brand-new recipe, before the list tools give it its key: unnamed, with the automatic icon,
 * masked until crafted, locked, and empty.
 * @returns {Recipe} The recipe.
 */
const buildNewRecipe = (): Recipe =>
{
  return {
    key: 'newRecipe',
    name: '',
    description: '',
    iconIndex: -1,
    maskedUntilCrafted: true,
    unlockedByDefault: false,
    categoryKeys: [],
    ingredients: [],
    tools: [],
    outputs: [],

    // a new recipe is untiered and not for sale until somebody prices it. now that no field on Recipe
    // is optional, `as Recipe` refuses a literal that forgets one - so this object is checked rather
    // than merely asserted.
    cost: [],
    tier: 0
  } as Recipe;
};

/**
 * The content of a brand-new category, before the list tools give it its key.
 * @returns {Category} The category.
 */
const buildNewCategory = (): Category =>
{
  return {
    key: 'newCategory',
    name: 'best category',
    description: 'fill in with some description about the category.',
    iconIndex: -1,
    unlockedByDefault: false,
  } as Category;
};

const craftingBoardListColumnWidth = virtualizedSidebarColumnWidth(
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
);

/**
 * First recipe output mapped to its items/weapons/armors DB row, or {@code null}.
 */
const recipeFirstOutputDatabaseRow = (
  recipe: Recipe,
  itemsById: ReadonlyMap<number, RPG_ItemDomainModel>,
  weaponsById: ReadonlyMap<number, RPG_WeaponDomainModel>,
  armorsById: ReadonlyMap<number, RPG_ArmorDomainModel>
): RPG_ItemDomainModel | RPG_WeaponDomainModel | RPG_ArmorDomainModel | null =>
{
  const output = recipe.outputs.at(0);
  if (output === undefined)
  {
    return null;
  }

  switch (output.type)
  {
    case CraftingComponentType.Item:
      return itemsById.get(output.id) ?? null;
    case CraftingComponentType.Weapon:
      return weaponsById.get(output.id) ?? null;
    case CraftingComponentType.Armor:
      return armorsById.get(output.id) ?? null;
    default:
      return null;
  }
};

/**
 * Sidebar icon matches plugin rules: {@link Recipe.iconIndex} when not {@code -1}; when {@code -1}, first output's DB icon; else {@code 0}.
 */
const recipeListRowIconIndex = (
  recipe: Recipe,
  itemsById: ReadonlyMap<number, RPG_ItemDomainModel>,
  weaponsById: ReadonlyMap<number, RPG_WeaponDomainModel>,
  armorsById: ReadonlyMap<number, RPG_ArmorDomainModel>
): number =>
{
  const explicit = Math.trunc(recipe.iconIndex);
  if (explicit !== -1)
  {
    return explicit;
  }

  return readDatabaseIconIndex(recipeFirstOutputDatabaseRow(recipe, itemsById, weaponsById, armorsById));
};

/**
 * What a recipe is called in the sidebar, and what its tooltip says.
 *
 * A recipe need not be named: an unnamed one borrows the name of what it produces, and one that
 * produces nothing recognizable falls back to its key, so a row is never blank.
 */
const recipeListRowLabels = (
  recipe: Recipe,
  itemsById: ReadonlyMap<number, RPG_ItemDomainModel>,
  weaponsById: ReadonlyMap<number, RPG_WeaponDomainModel>,
  armorsById: ReadonlyMap<number, RPG_ArmorDomainModel>
): { label: string; title: string } =>
{
  const outputRow = recipeFirstOutputDatabaseRow(recipe, itemsById, weaponsById, armorsById);
  const outputName = outputRow === null
    ? ''
    : outputRow.name;

  const displayName = recipe.name.length > 0
    ? recipe.name
    : outputName;

  // with nothing to display, the key is all the row has, and repeating it in the tooltip says nothing.
  if (displayName.length === 0)
  {
    return {
      label: recipe.key,
      title: recipe.key,
    };
  }

  return {
    label: displayName,
    title: `${recipe.key}: ${displayName}`,
  };
};

/**
 * The main board that encapsulates all things related to crafting.
 */
const CraftingBoard = () =>
{
  const {
    recipes,
    categories,
    ingredientTypes,
    professions,
    setRecipes,
    setCategories,
    setIngredientTypes,
    setProfessions,
    editRecipes,
    editCategories,
    editIngredientTypes,
    editProfessions,
    save,
    reload,
    loading,
    hasUnsavedEdits,
  } = useCrafting();

  const {
    byId: itemsById,
  } = useItems();
  const {
    byId: weaponsById,
  } = useWeapons();
  const {
    byId: armorsById,
  } = useArmors();

  const listRef = useRef<FixedSizeList>(null);
  const listWrapperRef = useRef<HTMLDivElement>(null);
  const categoryListWrapperRef = useRef<HTMLDivElement>(null);

  //region state
  const [ tabIndex, setTabIndex ] = useState(0);
  const [ selectedRecipe, setSelectedRecipe ] = useState<Recipe | null>(null);
  const [ selectedRecipeIndex, setSelectedRecipeIndex ] = useState<number>(0);

  const [ applicableCategories, setApplicableCategories ] = useState<string[]>([]);
  const [ currentIngredients, setCurrentIngredients ] = useState<CraftingComponent[]>([]);
  const [ currentTools, setCurrentTools ] = useState<CraftingComponent[]>([]);
  const [ currentOutputs, setCurrentOutputs ] = useState<CraftingComponent[]>([]);
  const [ currentCost, setCurrentCost ] = useState<CraftingComponent[]>([]);

  const [ selectedCategory, setSelectedCategory ] = useState<Category | null>(null);
  const [ selectedCategoryIndex, setSelectedCategoryIndex ] = useState<number>(0);

  const [ snackOpen, setSnackOpen ] = useState<boolean>(false);
  const [ snackMessage, setSnackMessage ] = useState<string>('');
  const [ snackSeverity, setSnackSeverity ] = useState<MuiSnackbarSeverity>(MuiSnackbarSeverity.Info);
  const [ snackVariant, setSnackVariant ] = useState<MuiSnackbarVariant>(MuiSnackbarVariant.Filled);
  //endregion state

  const recipeFirstOutput = useMemo(
    () => selectedRecipe === null
      ? null
      : recipeFirstOutputDatabaseRow(selectedRecipe, itemsById, weaponsById, armorsById),
    [ selectedRecipe, itemsById, weaponsById, armorsById ],
  );

  const recipeNamePlaceholderFromFirstOutput = useMemo(() =>
  {
    if (selectedRecipe === null || selectedRecipe.name.trim().length > 0) return '';
    return recipeFirstOutput?.name ?? '';
  }, [ selectedRecipe, recipeFirstOutput ]);

  const recipeDescriptionPlaceholderFromFirstOutput = useMemo(() =>
  {
    if (selectedRecipe === null || selectedRecipe.description.trim().length > 0) return '';
    return readDatabaseDescription(recipeFirstOutput);
  }, [ selectedRecipe, recipeFirstOutput ]);

  // both placeholder memos already blank themselves when the field is filled, so a placeholder that
  // survived is one that should be shown. The label has to be shrunk out of its way when it is.
  const showsRecipeNamePlaceholder = recipeNamePlaceholderFromFirstOutput.length > 0;
  const showsRecipeDescriptionPlaceholder = recipeDescriptionPlaceholderFromFirstOutput.length > 0;

  //region actions
  const handleSnack = (
    message: string,
    severity: MuiSnackbarSeverity = MuiSnackbarSeverity.Info,
    variant: MuiSnackbarVariant = MuiSnackbarVariant.Filled
  ) =>
  {
    setSnackMessage(message);
    setSnackSeverity(severity);
    setSnackVariant(variant);
    setSnackOpen(true);
  };

  const handleSnackClose = (
    _: any,
    reason?: string
  ) =>
  {
    if (reason === 'clickaway')
    {
      return;
    }

    setSnackOpen(false);
  };

  const handleRecipeListItemOnClickEvent = useCallback((
    index: number
  ) =>
  {
    setSelectedRecipeIndex(index);

    // -1 is an emptied list, which shows nothing; the copy and every list mirrored from it are cleared with it, or
    // the next edit would write a deleted recipe back.
    const recipe = index < 0
      ? undefined
      : recipes[ index ];
    if (recipe === undefined)
    {
      setSelectedRecipe(null);
      setApplicableCategories([]);
      setCurrentIngredients([]);
      setCurrentTools([]);
      setCurrentOutputs([]);
      setCurrentCost([]);
      return;
    }

    setSelectedRecipe(recipe);
    setApplicableCategories(recipe.categoryKeys);
    setCurrentIngredients(recipe.ingredients);
    setCurrentTools(recipe.tools);
    setCurrentOutputs(recipe.outputs);

    // a recipe authored before recipes could be bought carries no cost at all, which reads as
    // "not for sale" rather than as free.
    setCurrentCost(recipe.cost ?? []);
  }, [ recipes ]);

  // add, clone, delete, move, copy and paste recipes, with the selected recipe kept in the address bar. a clone
  // copies the whole recipe, tier and all.
  const recipeTools = useListRows<Recipe, Recipe>({
    listId: `${ConfigFilenames.Crafting}#recipes`,
    listLabel: 'Recipes',
    identity: RECIPE_IDENTITY,
    rows: recipes,
    edit: editRecipes,
    toRow: (recipe) => recipe,
    fromRow: (row) => row,
    blankRow: buildNewRecipe,
    selectedIndex: selectedRecipeIndex,
    onSelectIndex: handleRecipeListItemOnClickEvent,
    listWrapperRef,
    notify: handleSnack,
    addSeed: 'newRecipe',
    urlParam: 'recipeKey',
  });

  // a clear, paste or structural edit replaced recipes under the selection, so show the recipe as it now stands.
  useRowRevisionEffect(recipeTools.rowRevision, () => handleRecipeListItemOnClickEvent(selectedRecipeIndex));

  const linkedRecipeIndex = recipeTools.linkedIndex;

  /**
   * When crafting data is ready and no recipe is shown- on load, or after a reload cleared it- open the selected
   * recipe, unless a link is about to pick another, which the list tools select instead.
   */
  useEffect(() =>
  {
    if (loading || selectedRecipe !== null)
    {
      return;
    }

    const index = RowSelector.ownPick(recipes.length, selectedRecipeIndex, linkedRecipeIndex);
    if (index === -1)
    {
      return;
    }

    handleRecipeListItemOnClickEvent(index);
    requestAnimationFrame(() =>
    {
      listRef.current?.scrollToItem(index, 'start');
    });
  }, [ loading, recipes, selectedRecipe, handleRecipeListItemOnClickEvent, linkedRecipeIndex, selectedRecipeIndex ]);

  /**
   * Clamps the category selection index and syncs the form whenever categories change.
   */
  useEffect(() =>
  {
    if (loading || categories.length === 0)
    {
      return;
    }

    const idx = Math.min(Math.max(0, selectedCategoryIndex), categories.length - 1);
    if (idx !== selectedCategoryIndex)
    {
      setSelectedCategoryIndex(idx);
    }

    setSelectedCategory(categories[ idx ]);
  }, [ categories, loading, selectedCategoryIndex ]);

  const handleCategoryListItemOnClickEvent = (index: number) =>
  {
    setSelectedCategoryIndex(index);

    // -1 is an emptied list, which shows nothing.
    setSelectedCategory(index < 0
      ? null
      : categories[ index ] ?? null);
  };

  // add, clone, delete, move, copy and paste categories. the categories list draws itself, so it mounts the tools'
  // bar and menu on its own.
  const categoryTools = useListRows<Category, Category>({
    listId: `${ConfigFilenames.Crafting}#categories`,
    listLabel: 'Crafting categories',
    identity: CATEGORY_IDENTITY,
    rows: categories,
    edit: editCategories,
    toRow: (category) => category,
    fromRow: (row) => row,
    blankRow: buildNewCategory,
    selectedIndex: selectedCategoryIndex,
    onSelectIndex: handleCategoryListItemOnClickEvent,
    listWrapperRef: categoryListWrapperRef,
    notify: handleSnack,
    addSeed: 'newCategory',
  });
  const categoryDrag = useRowDrag({
    rowTools: categoryTools,
    rowCount: categories.length,
    listElement: () => categoryListWrapperRef.current,
  });
  //endregion actions

  //region updates
  const applyRecipes = (updatedRecipes: Recipe[]) =>
  {
    setRecipes(updatedRecipes);
  };

  const applyCategories = (updatedCategories: Category[]) =>
  {
    setCategories(updatedCategories);
  };

  const applyIngredientTypes = (updatedTypes: Crafting.IngredientType[]) =>
  {
    setIngredientTypes(updatedTypes);
  };

  const applyProfessions = (updatedProfessions: Crafting.Profession[]) =>
  {
    setProfessions(updatedProfessions);
  };

  const patchSelectedRecipe = (patch: Partial<Recipe>) =>
  {
    if (selectedRecipe === null)
    {
      return;
    }

    const updatedRecipe = {
      ...selectedRecipe,
      ...patch,
    } as Recipe;

    setSelectedRecipe(updatedRecipe);
    applyRecipes(recipes.with(selectedRecipeIndex, updatedRecipe));
  };

  const patchSelectedCategory = (patch: Partial<Category>) =>
  {
    if (selectedCategory === null)
    {
      return;
    }

    const updatedCategory = {
      ...selectedCategory,
      ...patch,
    } as Category;

    setSelectedCategory(updatedCategory);
    applyCategories(categories.with(selectedCategoryIndex, updatedCategory));
  };

  const handleRecipeKeyOnChangeEvent = (input: string) =>
  {
    patchSelectedRecipe({ key: input });
  };

  const handleRecipeNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedRecipe({ name: event.target.value });
  };

  const handleRecipeIconIndexOnChangeEvent = (value: number) =>
  {
    const updatedValue = value < -1
      ? -1
      : value;

    patchSelectedRecipe({ iconIndex: updatedValue });
  };

  const handleRecipeDescriptionOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedRecipe({ description: event.target.value });
  };

  const handleRecipeMaskedUntilCraftedOnCheckEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedRecipe({ maskedUntilCrafted: event.target.checked });
  };

  const handleRecipeUnlockedByDefaultOnCheckEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedRecipe({ unlockedByDefault: event.target.checked });
  };

  const handleRecipeTierOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    // a blank box is untiered rather than zero-priced, and both read as 0 to the plugin.
    const parsed = Number.parseInt(event.target.value, 10);

    patchSelectedRecipe({ tier: Number.isNaN(parsed) ? 0 : parsed });
  };

  const handleCategoryKeyOnChangeEvent = (input: string) =>
  {
    patchSelectedCategory({ key: input });
  };

  const handleCategoryNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedCategory({ name: event.target.value });
  };

  const handleCategoryIconIndexOnChangeEvent = (value: number) =>
  {
    const updatedValue = value < -1
      ? -1
      : value;

    patchSelectedCategory({ iconIndex: updatedValue });
  };

  const handleCategoryUnlockedByDefaultOnCheckEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedCategory({ unlockedByDefault: event.target.checked });
  };

  const handleCategoryDescriptionOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedCategory({ description: event.target.value });
  };

  /**
   * Files this category under a profession, which is what decides the scrap its recipes are bought with and the
   * price ladder their tiers read from.
   * @param {Crafting.Profession | null} profession The chosen profession, or null when cleared.
   */
  const handleCategoryProfessionOnChangeEvent = (profession: Crafting.Profession | null) =>
  {
    // clearing the picker has to write an empty key rather than dropping the field, or the change would look
    // applied here while the previous profession survived in the saved file.
    patchSelectedCategory({ professionKey: profession === null ? '' : profession.key });
  };

  const updateCraftingComponentList = (
    craftingComponents: CraftingComponent[],
    craftingListType: CraftingListType
  ) =>
  {
    if (selectedRecipe === null)
    {
      return;
    }

    switch (craftingListType)
    {
      case CraftingListType.Ingredients:
        setCurrentIngredients(craftingComponents);
        patchSelectedRecipe({ ingredients: craftingComponents });
        break;
      case CraftingListType.Tools:
        setCurrentTools(craftingComponents);
        patchSelectedRecipe({ tools: craftingComponents });
        break;
      case CraftingListType.Outputs:
        setCurrentOutputs(craftingComponents);
        patchSelectedRecipe({ outputs: craftingComponents });
        break;
      case CraftingListType.Cost:
        setCurrentCost(craftingComponents);
        patchSelectedRecipe({ cost: craftingComponents });
        break;
    }
  };

  const handleReloadButtonOnClickEvent = async () =>
  {
    await reload();
    setSelectedRecipe(null);
    setApplicableCategories([]);
    setCurrentIngredients([]);
    setCurrentTools([]);
    setCurrentOutputs([]);
    handleSnack('Crafting data has been reloaded successfully.', MuiSnackbarSeverity.Success);
  };
  //endregion updates

  //region render
  /**
   * Virtualized recipe list row (label + first-output icon).
   */
  const getRecipeSidebarRow = useCallback((index: number): VirtualizedSidebarRow =>
  {
    const recipe = recipes.at(index);
    if (!recipe)
    {
      return {
        type: 'spacer',
      };
    }

    const { label, title } = recipeListRowLabels(recipe, itemsById, weaponsById, armorsById);

    return {
      type: 'item',
      label,
      title,
      iconIndex: recipeListRowIconIndex(recipe, itemsById, weaponsById, armorsById),
    };
  }, [ recipes, itemsById, weaponsById, armorsById ]);

  /**
   * Picks the marker for one category row: the shown category, another row of a Shift-click run, or any other row.
   * @param {number} index The row.
   * @returns {React.JSX.Element} The marker.
   */
  const renderCategoryListIcon = (index: number) =>
  {
    // mark the category the editor is showing.
    if (selectedCategoryIndex === index)
    {
      return <DonutSmall color={'secondary'}/>;
    }

    // mark the other rows of a run, which a copy takes along with it, the way every list marks them.
    if (categoryTools.isSelected(index))
    {
      return <DoubleArrow/>;
    }

    return <DonutLarge color={'info'}/>;
  };

  const renderCategoryListItem = (
    category: Category,
    index: number
  ) =>
  {
    return (
      <ListItem
        key={index}
        dense
        disableGutters
        data-row-index={index}
      >
        <ListItemButton
          onMouseDown={(event) =>
          {
            // keep keyboard focus on the list, so Del, the arrows and the copy keys keep working.
            event.preventDefault();
          }}
          onClick={(event) => categoryTools.onRowClick(index, event)}
          onContextMenu={(event) => categoryTools.onRowContextMenu(index, event)}
          selected={categoryTools.isSelected(index)}
          sx={dragRowSx(categoryDrag, index, categories.length)}
        >
          <RowGrip {...categoryDrag.gripProps(index)}/>
          <ListItemIcon>
            {renderCategoryListIcon(index)}
          </ListItemIcon>
          <EntryText
            primary={`${category.key}: ${category.name}`}
            disableTypography/>
        </ListItemButton>
      </ListItem>
    );
  };
  //endregion render

  useBoardActions({
    onSave: async () =>
    {
      // every block of the configuration has to be named here. anything left out is not merely unsaved - it is
      // written away, because this replaces the file rather than patching it.
      await save({ recipes, categories, ingredientTypes, professions } as Configuration);
      handleSnack('Crafting data has been saved successfully.');
    },
    canSave: hasUnsavedEdits && !loading,
    onReload: handleReloadButtonOnClickEvent,
    canReload: !loading,
  });

  if (loading)
  {
    return (
      <Box sx={{
        flex: 1,
        minHeight: 0,
        overflow: 'auto',
        p: 2,
      }}>
        <Typography>Loading crafting configuration...</Typography>
      </Box>
    );
  }

  const categoryPickerOptions = [ ...categories ]
    .filter((c) => c.name !== '' && !c.name.startsWith('=='))
    .sort((a, b) => a.key.localeCompare(b.key));

  const categoryPickerValue = categoryPickerOptions.filter((c) => applicableCategories.includes(c.key));

  /**
   * The recipe editor, or a prompt to pick one when nothing is selected.
   */
  const renderRecipesTab = () =>
  {
    if (selectedRecipe === null)
    {
      return (
        <BoardEmptyState
          icon={<Construction sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
          message={'Select a recipe from the list, or add one with the button under it.'}
        />
      );
    }

    return (
      <Stack spacing={2}>
        <BoardSectionCard title={'Recipe'}>
          <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
            <Grid size={3}>
              <KeyTextField
                value={selectedRecipe.key}
                onChange={handleRecipeKeyOnChangeEvent}
                takenKeys={RowIdentities.otherKeys(RECIPE_IDENTITY, recipes, selectedRecipeIndex)}
              />
            </Grid>

            <Grid size={4}>
              <TextField
                variant={'outlined'}
                label={'Name'}
                value={selectedRecipe.name}
                onChange={handleRecipeNameOnChangeEvent}
                size={'small'}
                fullWidth
                InputLabelProps={showsRecipeNamePlaceholder
                  ? { shrink: true }
                  : undefined}
                placeholder={showsRecipeNamePlaceholder
                  ? recipeNamePlaceholderFromFirstOutput
                  : undefined}
              />
            </Grid>

            <Grid size={2}>
              <Stack spacing={0.5}>
                <FormControlLabel
                  control={
                    <Switch
                      size={'small'}
                      checked={selectedRecipe.iconIndex === -1}
                      onChange={(e) => handleRecipeIconIndexOnChangeEvent(e.target.checked
                        ? -1
                        : 0)}
                    />
                  }
                  label={'Auto icon'}
                />
                {selectedRecipe.iconIndex !== -1 && (
                  <IconIndexField
                    value={selectedRecipe.iconIndex}
                    onChange={handleRecipeIconIndexOnChangeEvent}
                  />
                )}
              </Stack>
            </Grid>

            <Grid size={3}>
              <Stack spacing={0}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={selectedRecipe.unlockedByDefault}
                      checkedIcon={<LockOpen/>}
                      icon={<Lock/>}
                      onChange={handleRecipeUnlockedByDefaultOnCheckEvent}
                    />
                  }
                  label={selectedRecipe.unlockedByDefault
                    ? 'Unlocked by default'
                    : 'Locked by default'}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={selectedRecipe.maskedUntilCrafted}
                      checkedIcon={<VisibilityOff/>}
                      icon={<Visibility/>}
                      onChange={handleRecipeMaskedUntilCraftedOnCheckEvent}
                    />
                  }
                  label={selectedRecipe.maskedUntilCrafted
                    ? 'Masked until crafted'
                    : 'Visible immediately'}
                />
                <TextField
                  variant={'outlined'}
                  label={'Tier'}
                  type={'number'}
                  value={selectedRecipe.tier ?? 0}
                  onChange={handleRecipeTierOnChangeEvent}
                  size={'small'}
                  helperText={(selectedRecipe.cost?.length ?? 0) > 0
                    ? 'Overridden by the cost below'
                    : 'Sets the scrap price; 0 is not for sale'}
                />
              </Stack>
            </Grid>

            <Grid size={8}>
              <TextField
                variant={'outlined'}
                label={'Description'}
                value={selectedRecipe.description}
                onChange={handleRecipeDescriptionOnChangeEvent}
                size={'small'}
                multiline
                fullWidth
                rows={4}
                InputLabelProps={showsRecipeDescriptionPlaceholder
                  ? { shrink: true }
                  : undefined}
                placeholder={showsRecipeDescriptionPlaceholder
                  ? recipeDescriptionPlaceholderFromFirstOutput
                  : undefined}
              />
            </Grid>

            <Grid size={4}>
              <Autocomplete<Category, true>
                multiple
                size={'small'}
                options={categoryPickerOptions}
                value={categoryPickerValue}
                onChange={(_, newValue) =>
                {
                  const sorted = newValue.map((c) => c.key).sort();
                  setApplicableCategories(sorted);
                  patchSelectedRecipe({ categoryKeys: sorted });
                }}
                disableCloseOnSelect
                groupBy={(option) => option.key.split('-')[ 0 ]}
                getOptionKey={(option) => option.key}
                getOptionLabel={(option) => option.name}
                isOptionEqualToValue={(a, b) => a.key === b.key}
                slotProps={{
                  listbox: { sx: { maxHeight: '400px' } },
                }}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => (
                    <Chip
                      {...getTagProps({ index })}
                      key={option.key}
                      label={option.name}
                      size={'small'}
                    />
                  ))
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    size={'small'}
                    label={'Categories'}
                    placeholder={applicableCategories.length === 0
                      ? 'None assigned'
                      : ''}
                  />
                )}
              />
            </Grid>
          </Grid>
        </BoardSectionCard>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 2,
            width: '100%',
            alignItems: 'stretch',
          }}
        >
          <CraftingComponentList
            type={CraftingListType.Ingredients}
            updateRecipeFunc={updateCraftingComponentList}
            components={currentIngredients}
            handleSnack={handleSnack}
          />
          <CraftingComponentList
            type={CraftingListType.Tools}
            updateRecipeFunc={updateCraftingComponentList}
            components={currentTools}
            handleSnack={handleSnack}
          />
          <CraftingComponentList
            type={CraftingListType.Outputs}
            updateRecipeFunc={updateCraftingComponentList}
            components={currentOutputs}
            handleSnack={handleSnack}
          />
          <CraftingComponentList
            type={CraftingListType.Cost}
            updateRecipeFunc={updateCraftingComponentList}
            components={currentCost}
            handleSnack={handleSnack}
          />
        </Box>
      </Stack>
    );
  };

  return <>
    <EditorBoardSplitLayout
      sidebarColumnWidth={craftingBoardListColumnWidth}
      sidebar={
        <VirtualizedSidebarList
          ref={listRef}
          itemCount={recipes.length}
          itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
          fillContainer
          listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
          labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
          selectedIndex={selectedRecipeIndex}
          getRow={getRecipeSidebarRow}
          onSelectIndex={(index) =>
          {
            handleRecipeListItemOnClickEvent(index);
          }}
          listWrapperRef={listWrapperRef}
          searchable
          searchLabel={'Search recipes'}
          rowTools={recipeTools}
        />
      }
    >
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 1 }}>
        <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)}>
          <Tab label={'Recipes'} id={'crafting-tab-0'} aria-controls={'crafting-tabpanel-0'}/>
          <Tab label={'Categories'} id={'crafting-tab-1'} aria-controls={'crafting-tabpanel-1'}/>
          <Tab label={'Ingredient Types'} id={'crafting-tab-2'} aria-controls={'crafting-tabpanel-2'}/>
          <Tab label={'Professions'} id={'crafting-tab-3'} aria-controls={'crafting-tabpanel-3'}/>
        </Tabs>
      </Box>

      {tabIndex === 0 && renderRecipesTab()}

      {tabIndex === 1 && (
        <Grid container rowSpacing={2} columnSpacing={2} sx={{ height: '100%' }}>
          <Grid size={4}>
            <BoardSectionCard title={'Categories'} density={'compact'}>
              <div
                ref={categoryListWrapperRef}
                tabIndex={0}
                role={'listbox'}
                onKeyDown={categoryTools.onListKeyDown}
                style={{ ...SELF_DRAWN_ROWS_STYLE, cursor: 'context-menu' }}
              >
                <List dense>
                  {categories.map((category, index) => renderCategoryListItem(category, index))}
                </List>
              </div>
              <RowToolsMenu {...categoryTools.menu}/>
              <RowToolsBar {...categoryTools.bar}/>
            </BoardSectionCard>
          </Grid>

          <Grid size={8}>
            {selectedCategory !== null
              ? (
                <BoardSectionCard title={'Category'}>
                  <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
                    <Grid size={6}>
                      <KeyTextField
                        value={selectedCategory.key}
                        onChange={handleCategoryKeyOnChangeEvent}
                        takenKeys={RowIdentities.otherKeys(CATEGORY_IDENTITY, categories, selectedCategoryIndex)}
                      />
                    </Grid>

                    <Grid size={6}>
                      <TextField
                        variant={'outlined'}
                        label={'Name'}
                        value={selectedCategory.name}
                        onChange={handleCategoryNameOnChangeEvent}
                        size={'small'}
                        fullWidth
                      />
                    </Grid>

                    <Grid size={12}>
                      <Stack direction={'row'} spacing={3} alignItems={'flex-start'}>
                        <Stack spacing={0.5}>
                          <FormControlLabel
                            control={
                              <Switch
                                size={'small'}
                                checked={selectedCategory.iconIndex === -1}
                                onChange={(e) => handleCategoryIconIndexOnChangeEvent(e.target.checked
                                  ? -1
                                  : 0)}
                              />
                            }
                            label={'Auto icon'}
                          />
                          {selectedCategory.iconIndex !== -1 && (
                            <IconIndexField
                              value={selectedCategory.iconIndex}
                              onChange={handleCategoryIconIndexOnChangeEvent}
                            />
                          )}
                        </Stack>

                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={selectedCategory.unlockedByDefault}
                              checkedIcon={<LockOpen/>}
                              icon={<Lock/>}
                              onChange={handleCategoryUnlockedByDefaultOnCheckEvent}
                            />
                          }
                          label={selectedCategory.unlockedByDefault
                            ? 'Unlocked by default'
                            : 'Locked by default'}
                        />
                      </Stack>
                    </Grid>

                    <Grid size={12}>
                      <Autocomplete
                        options={professions}
                        value={professions.find((p) => p.key === selectedCategory.professionKey) ?? null}
                        onChange={(_, newValue) => handleCategoryProfessionOnChangeEvent(newValue)}
                        getOptionLabel={(profession) => `${profession.key}: ${profession.name}`}
                        isOptionEqualToValue={(option, value) => option.key === value.key}
                        size={'small'}
                        fullWidth
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            variant={'outlined'}
                            label={'Profession'}
                            helperText={'Which craft this belongs to. Decides the scrap and the tier prices.'}
                          />
                        )}
                      />
                    </Grid>

                    <Grid size={12}>
                      <TextField
                        variant={'outlined'}
                        label={'Description'}
                        value={selectedCategory.description}
                        onChange={handleCategoryDescriptionOnChangeEvent}
                        size={'small'}
                        multiline
                        fullWidth
                        rows={4}
                      />
                    </Grid>
                  </Grid>
                </BoardSectionCard>
              )
              : (
                <BoardEmptyState
                  icon={<DonutLarge sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
                  message={'Select a category from the list, or add one with the button under it.'}
                />
              )}
          </Grid>
        </Grid>
      )}

      {tabIndex === 2 && (
        <IngredientTypesTab
          types={ingredientTypes}
          onChange={applyIngredientTypes}
          onEdit={editIngredientTypes}
        />
      )}

      {tabIndex === 3 && (
        <ProfessionsTab
          professions={professions}
          onChange={applyProfessions}
          onEdit={editProfessions}
        />
      )}
    </EditorBoardSplitLayout>

      <Snackbar open={snackOpen} autoHideDuration={2500} onClose={handleSnackClose}>
        <Alert
          onClose={handleSnackClose}
          severity={snackSeverity}
          variant={snackVariant}
          sx={{ width: '100%' }}
        >
          {snackMessage}
        </Alert>
      </Snackbar>
  </>;
};

export default CraftingBoard;
