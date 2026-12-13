import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Chip,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add,
  AddTask,
  ArrowDownward,
  ArrowUpward,
  Block,
  Category,
  ContentCopy,
  DeleteOutline,
  Edit,
  ExpandMore,
  Style,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { MuiSnackbarSeverity, MuiSnackbarVariant } from '@core/enums/MuiSnackbar.ts';

import { useBoardActions } from '@presentation/context/board-actions.context.tsx';
import KeyTextField from '../../../components/core/KeyTextField.tsx';
import { OmniObjectiveType } from '@core/enums/OmniObjectiveType.ts';
import ObjectiveLogs from './ObjectiveLogs.tsx';
import ObjectiveFulfillmentData from './ObjectiveFulfillmentData.tsx';
import OmniObjectiveFetchType from './OmniObjectiveFetchType.ts';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { IconIndexField } from '@presentation/components/icons/IconIndexField.tsx';

import EditorBoardSplitLayout from '@presentation/components/board/EditorBoardSplitLayout.tsx';
import { useQuests } from '@presentation/context/resources/quests.context.tsx';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import { useRowRevisionEffect } from '@presentation/hooks/useRowRevisionEffect.ts';
import {
  VirtualizedSidebarList,
  virtualizedSidebarColumnWidth,
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import type { VirtualizedSidebarRow } from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { RowToolsBar, SELF_DRAWN_ROWS_STYLE } from '@presentation/components/board/RowToolsBar.tsx';
import { RowToolsMenu } from '@presentation/components/board/RowToolsMenu.tsx';
import { dragRowSx, RowGrip } from '@presentation/components/board/RowGrip.tsx';
import { useRowDrag } from '@presentation/hooks/useRowDrag.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { categoryDeleteCheck, tagDeleteCheck } from '@services/quests/QuestListChecks.ts';import { RowSelector } from '@services/rows/RowSelector.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';
import { clonedObjectiveKey, newObjectiveKey, objectiveKeyWarning, otherObjectiveKeys } from '@services/quests/ObjectiveKeys.ts';
import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';
import Configuration = Questopedia.Configuration;
import OmniQuest = Questopedia.OmniQuest;
import OmniTag = Questopedia.OmniTag;
import OmniCategory = Questopedia.OmniCategory;
import OmniObjective = Questopedia.OmniObjective;
import IndiscriminateData = Questopedia.IndiscriminateData;
import DestinationData = Questopedia.DestinationData;
import FetchData = Questopedia.FetchData;
import SlayData = Questopedia.SlayData;
import QuestData = Questopedia.QuestData;

/**
 * How the list tools know a quest, a category and a tag: each by its key.
 */
const QUEST_IDENTITY = keyedByKey<OmniQuest>();
const CATEGORY_IDENTITY = keyedByKey<OmniCategory>();
const TAG_IDENTITY = keyedByKey<OmniTag>();

/**
 * The content of a brand-new category, before the list tools give it its key.
 * @returns {OmniCategory} The category.
 */
const buildNewCategory = (): OmniCategory =>
{
  return { key: 'newCategory', name: 'NEW', iconIndex: -1 } as OmniCategory;
};

/**
 * The content of a brand-new tag, before the list tools give it its key.
 * @returns {OmniTag} The tag.
 */
const buildNewTag = (): OmniTag =>
{
  return { key: 'newTag', name: 'NEW', iconIndex: -1 } as OmniTag;
};

const QuestBoard = () =>
{
  const {
    quests,
    tags,
    categories,
    setQuests,
    setTags,
    setCategories,
    editQuests,
    editTags,
    editCategories,
    save,
    reload,
    loading,
    hasUnsavedEdits,
  } = useQuests();

  const listWrapperRef = useRef<HTMLDivElement>(null);
  const categoryListWrapperRef = useRef<HTMLDivElement>(null);
  const tagListWrapperRef = useRef<HTMLDivElement>(null);

  const [ tabIndex, setTabIndex ] = useState(0);

  const [ selectedQuest, setSelectedQuest ] = useState<OmniQuest | null>(null);
  const [ selectedQuestIndex, setSelectedQuestIndex ] = useState<number>(0);

  const [ objectives, setObjectives ] = useState<OmniObjective[]>([]);
  const [ expandedObjectiveIdx, setExpandedObjectiveIdx ] = useState<number | null>(0);

  const [ selectedCategory, setSelectedCategory ] = useState<OmniCategory | null>(null);
  const [ selectedCategoryIndex, setSelectedCategoryIndex ] = useState<number>(0);

  const [ applicableTags, setApplicableTags ] = useState<string[]>([]);
  const [ selectedTag, setSelectedTag ] = useState<OmniTag | null>(null);
  const [ selectedTagIndex, setSelectedTagIndex ] = useState<number>(0);

  const [ snackOpen, setSnackOpen ] = useState<boolean>(false);
  const [ snackMessage, setSnackMessage ] = useState<string>('');
  const [ snackSeverity, setSnackSeverity ] = useState<MuiSnackbarSeverity>(MuiSnackbarSeverity.Info);
  const [ snackVariant, setSnackVariant ] = useState<MuiSnackbarVariant>(MuiSnackbarVariant.Filled);

  const handleSnackClose = (_: any, reason?: string) =>
  {
    if (reason === 'clickaway') return;
    setSnackOpen(false);
  };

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

  const handleReloadButtonOnClickEvent = async () =>
  {
    try
    {
      setSelectedQuest(null);
      setObjectives([]);
      await reload();
      handleSnack('Quests data has been reloaded successfully.', MuiSnackbarSeverity.Success);
    }
    catch (error)
    {
      const message = error instanceof Error ? error.message : 'Unknown error.';
      handleSnack(`Failed to reload quests data: ${message}`, MuiSnackbarSeverity.Error);
    }
  };

  const updateQuest = (updatedQuest: OmniQuest, questIndex: number) =>
  {
    setSelectedQuest(updatedQuest);
    setQuests(quests.with(questIndex, updatedQuest));
  };

  const updateObjective = (updatedObjective: OmniObjective, objectiveIndex: number) =>
  {
    if (!selectedQuest) return;
    const updatedObjectives = objectives.with(objectiveIndex, updatedObjective);
    setObjectives(updatedObjectives);
    updateQuest({ ...selectedQuest, objectives: updatedObjectives } as OmniQuest, selectedQuestIndex);
  };

  const patchObjective = (idx: number, patch: Partial<OmniObjective>) =>
  {
    updateObjective({ ...objectives[idx], ...patch }, idx);
  };

  const handleQuestListItemOnClickEvent = (index: number) =>
  {
    setSelectedQuestIndex(index);

    // -1 is an emptied list, which shows nothing; the copy and its objectives are cleared with it, or the next edit
    // would write a deleted quest back.
    const quest = index < 0
      ? undefined
      : quests[ index ];
    if (quest === undefined)
    {
      setSelectedQuest(null);
      setApplicableTags([]);
      setObjectives([]);
      setExpandedObjectiveIdx(null);
      return;
    }

    setSelectedQuest(quest);
    setApplicableTags(quest.tagKeys);
    setObjectives(quest.objectives);
    setExpandedObjectiveIdx(quest.objectives.length > 0 ? 0 : null);
  };

  const patchQuest = (patch: Partial<OmniQuest>) =>
  {
    if (!selectedQuest) return;
    updateQuest({ ...selectedQuest, ...patch } as OmniQuest, selectedQuestIndex);
  };

  const handleTagsChange = (newTagObjects: OmniTag[]) =>
  {
    const sorted = newTagObjects.map(t => t.key).sort();
    setApplicableTags(sorted);
    patchQuest({ tagKeys: sorted });
  };

  /**
   * The content of a brand-new objective, under the key minted for it.
   * @param {string} key The objective's key, which no other objective in its quest uses.
   * @returns {OmniObjective} The objective.
   */
  const buildNewObjective = (key: string): OmniObjective =>
  {
    return {
      key,
      type: OmniObjectiveType.Indiscriminate,
      description: 'Do the needful.',
      logs: { inactive: '', active: '', completed: '', failed: '', missed: '' },
      fulfillment: {
        indiscriminate: { hint: '' } as IndiscriminateData,
        destination: { mapId: -1, x1: -1, x2: -1, y1: -1, y2: -1 } as DestinationData,
        fetch: { id: -1, type: OmniObjectiveFetchType.Unset, amount: -1 } as FetchData,
        slay: { id: -1, amount: -1, minTier: 0, mutant: false, stateIds: [], label: '' } as SlayData,
        quest: { keys: [] } as QuestData,
      },
      hiddenByDefault: true,
      isOptional: false,
    } as OmniObjective;
  };

  /**
   * The content of a brand-new quest, before the list tools give it its key: filed under the first category, with
   * one objective to start from.
   * @returns {OmniQuest} The quest.
   */
  const buildNewQuest = (): OmniQuest =>
  {
    return {
      key: 'newQuest',
      name: 'The New Quest!',
      overview: 'Its a new quest to do new things.',
      tagKeys: [],
      categoryKey: categories.at(0)?.key ?? '',
      recommendedLevel: 0,
      unknownHint: '',
      objectives: [ buildNewObjective(newObjectiveKey([])) ],
    } as OmniQuest;
  };

  const handleAddNewObjective = (insertAt: number) =>
  {
    if (!selectedQuest) return;

    // the new objective is keyed apart from every other; its place in the list is its order.
    const newObjective = buildNewObjective(newObjectiveKey(objectives));
    const updatedObjectives = objectives.toSpliced(insertAt, 0, newObjective);
    setObjectives(updatedObjectives);
    updateQuest({ ...selectedQuest, objectives: updatedObjectives } as OmniQuest, selectedQuestIndex);
    setExpandedObjectiveIdx(insertAt);
  };

  const handleCloneObjective = (idx: number) =>
  {
    if (!selectedQuest) return;
    const original = objectives[idx];

    // the copy takes a key of its own, since events could never tell two objectives sharing one apart.
    const cloned = {
      ...original,
      key: clonedObjectiveKey(original, objectives),
      description: `${original.description} (COPY)`,
    } as OmniObjective;
    const updatedObjectives = objectives.toSpliced(idx + 1, 0, cloned);
    setObjectives(updatedObjectives);
    updateQuest({ ...selectedQuest, objectives: updatedObjectives } as OmniQuest, selectedQuestIndex);
    setExpandedObjectiveIdx(idx + 1);
  };

  const handleDeleteObjective = (idx: number) =>
  {
    if (!selectedQuest) return;
    if (objectives.length <= 1)
    {
      handleSnack('Cannot delete last objective, consider modifying it instead.', MuiSnackbarSeverity.Error);
      return;
    }
    const updatedObjectives = objectives.toSpliced(idx, 1);
    setObjectives(updatedObjectives);
    updateQuest({ ...selectedQuest, objectives: updatedObjectives } as OmniQuest, selectedQuestIndex);
    if (expandedObjectiveIdx !== null && expandedObjectiveIdx >= updatedObjectives.length)
    {
      setExpandedObjectiveIdx(Math.max(0, updatedObjectives.length - 1));
    }
  };

  const handleMoveObjectiveUp = (idx: number) =>
  {
    if (!selectedQuest || idx === 0) return;

    // moving changes only the order; every objective keeps its key, so events still reach the same one.
    const updated = [...objectives];
    [ updated[idx - 1], updated[idx] ] = [ updated[idx], updated[idx - 1] ];
    setObjectives(updated);
    updateQuest({ ...selectedQuest, objectives: updated } as OmniQuest, selectedQuestIndex);
    setExpandedObjectiveIdx(idx - 1);
  };

  const handleMoveObjectiveDown = (idx: number) =>
  {
    if (!selectedQuest || idx >= objectives.length - 1) return;

    // moving changes only the order; every objective keeps its key, so events still reach the same one.
    const updated = [...objectives];
    [ updated[idx], updated[idx + 1] ] = [ updated[idx + 1], updated[idx] ];
    setObjectives(updated);
    updateQuest({ ...selectedQuest, objectives: updated } as OmniQuest, selectedQuestIndex);
    setExpandedObjectiveIdx(idx + 1);
  };

  const handleCategoryListItemOnClickEvent = (index: number) =>
  {
    setSelectedCategoryIndex(index);

    // -1 is an emptied list, which shows nothing.
    setSelectedCategory(index < 0
      ? null
      : categories[ index ] ?? null);
  };

  const handleCategoryKeyOnChangeEvent = (key: string) =>
  {
    if (!selectedCategory) return;
    const updated = { ...selectedCategory, key } as OmniCategory;
    setSelectedCategory(updated);
    setCategories(categories.with(selectedCategoryIndex, updated));
  };

  const handleCategoryNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    if (!selectedCategory) return;
    const updated = { ...selectedCategory, name: event.target.value } as OmniCategory;
    setSelectedCategory(updated);
    setCategories(categories.with(selectedCategoryIndex, updated));
  };

  const handleCategoryIconIndexOnChangeEvent = (value: number) =>
  {
    if (!selectedCategory) return;
    const updated = { ...selectedCategory, iconIndex: value < -1 ? -1 : value } as OmniCategory;
    setSelectedCategory(updated);
    setCategories(categories.with(selectedCategoryIndex, updated));
  };

  const handleTagListItemOnClickEvent = (index: number) =>
  {
    setSelectedTagIndex(index);

    // -1 is an emptied list, which shows nothing.
    setSelectedTag(index < 0
      ? null
      : tags[ index ] ?? null);
  };

  const handleTagKeyOnChangeEvent = (key: string) =>
  {
    if (!selectedTag) return;
    const updated = { ...selectedTag, key } as OmniTag;
    setSelectedTag(updated);
    setTags(tags.with(selectedTagIndex, updated));
  };

  const handleTagNameOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    if (!selectedTag) return;
    const updated = { ...selectedTag, name: event.target.value } as OmniTag;
    setSelectedTag(updated);
    setTags(tags.with(selectedTagIndex, updated));
  };

  const handleTagIconIndexOnChangeEvent = (value: number) =>
  {
    if (!selectedTag) return;
    const updated = { ...selectedTag, iconIndex: value < -1 ? -1 : value } as OmniTag;
    setSelectedTag(updated);
    setTags(tags.with(selectedTagIndex, updated));
  };

  const QUEST_LABEL_MIN_CH = 40;
  const questBoardListColumnWidth = virtualizedSidebarColumnWidth(
    VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
    QUEST_LABEL_MIN_CH,
  );

  const getQuestSidebarRow = (index: number): VirtualizedSidebarRow =>
  {
    const omniQuest = quests.at(index);
    if (!omniQuest) return { type: 'spacer' };
    const label = `[${omniQuest.key}]: ${omniQuest.name}`;
    const categoryIconIndex = categories.find(c => c.key === omniQuest.categoryKey)?.iconIndex;
    return {
      type: 'item',
      label,
      title: label,
      iconIndex: categoryIconIndex,
      labelSx: { fontFamily: 'monospace' },
    };
  };

  const selectedTagObjects = tags.filter(t => applicableTags.includes(t.key));

  // add, clone, delete, move, copy and paste quests, with the selected quest kept in the address bar. a clone copies
  // the whole quest under a new key, objectives and all.
  const questTools = useListRows<OmniQuest, OmniQuest>({
    listId: `${ConfigFilenames.Quests}#quests`,
    listLabel: 'Quests',
    identity: QUEST_IDENTITY,
    rows: quests,
    edit: editQuests,
    toRow: (quest) => quest,
    fromRow: (row) => row,
    blankRow: buildNewQuest,
    selectedIndex: selectedQuestIndex,
    onSelectIndex: handleQuestListItemOnClickEvent,
    listWrapperRef,
    notify: handleSnack,
    addSeed: 'newQuest',
    urlParam: 'questKey',
  });

  // the categories and tags draw their own two-line rows, and each mounts the tools' bar and menu itself. neither
  // can be deleted without saying how many quests lose one, and the last category can't be deleted at all.
  const categoryTools = useListRows<OmniCategory, OmniCategory>({
    listId: `${ConfigFilenames.Quests}#categories`,
    listLabel: 'Quest categories',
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
    deleteCheck: (rows, indices) => categoryDeleteCheck(rows, indices, quests),
  });
  const tagTools = useListRows<OmniTag, OmniTag>({
    listId: `${ConfigFilenames.Quests}#tags`,
    listLabel: 'Quest tags',
    identity: TAG_IDENTITY,
    rows: tags,
    edit: editTags,
    toRow: (tag) => tag,
    fromRow: (row) => row,
    blankRow: buildNewTag,
    selectedIndex: selectedTagIndex,
    onSelectIndex: handleTagListItemOnClickEvent,
    listWrapperRef: tagListWrapperRef,
    notify: handleSnack,
    addSeed: 'newTag',
    deleteCheck: (rows, indices) => tagDeleteCheck(rows, indices, quests),
  });

  // the categories and tags drag by their grips; the quests drag in the shared list, which wires its own.
  const categoryDrag = useRowDrag({
    rowTools: categoryTools,
    rowCount: categories.length,
    listElement: () => categoryListWrapperRef.current,
  });
  const tagDrag = useRowDrag({
    rowTools: tagTools,
    rowCount: tags.length,
    listElement: () => tagListWrapperRef.current,
  });

  // a clear, paste or structural edit replaced rows under a selection, so show each list's row as it now stands.
  useRowRevisionEffect(questTools.rowRevision, () => handleQuestListItemOnClickEvent(selectedQuestIndex));
  useRowRevisionEffect(categoryTools.rowRevision, () => handleCategoryListItemOnClickEvent(selectedCategoryIndex));
  useRowRevisionEffect(tagTools.rowRevision, () => handleTagListItemOnClickEvent(selectedTagIndex));

  const { linkedIndex } = questTools;

  // with no quest shown- on load, or after a reload cleared it- show the selected one, unless a link is about to pick
  // another.
  useEffect(() =>
  {
    if (selectedQuest !== null) return;
    const index = RowSelector.ownPick(quests.length, selectedQuestIndex, linkedIndex);
    if (index !== -1) handleQuestListItemOnClickEvent(index);
  }, [ quests ]);

  useEffect(() =>
  {
    if (categories.length > 0 && selectedCategory === null)
    {
      setSelectedCategory(categories[0]);
      setSelectedCategoryIndex(0);
    }
  }, [ categories ]);

  useEffect(() =>
  {
    if (tags.length > 0 && selectedTag === null)
    {
      setSelectedTag(tags[0]);
      setSelectedTagIndex(0);
    }
  }, [ tags ]);

  useBoardActions({
    onSave: async () =>
    {
      await save({ quests, tags, categories } as Configuration);
    },
    canSave: hasUnsavedEdits && !loading,
    onReload: handleReloadButtonOnClickEvent,
    canReload: !loading,
  });

  if (loading)
  {
    return (
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
        <Typography>Loading quests configuration…</Typography>
      </Box>
    );
  }

  return <>
    <Box sx={{
      flex: 1,
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      <EditorBoardSplitLayout
        sidebarColumnWidth={questBoardListColumnWidth}
        sidebar={
          <VirtualizedSidebarList
            itemCount={quests.length}
            itemSize={30}
            fillContainer
            listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
            labelMinCh={QUEST_LABEL_MIN_CH}
            selectedIndex={selectedQuestIndex}
            getRow={getQuestSidebarRow}
            onSelectIndex={(index) => handleQuestListItemOnClickEvent(index)}
            listWrapperRef={listWrapperRef}
            rowTools={questTools}
          />
        }
      >
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
          <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)}>
            <Tab label={'Quest'} id={'quest-tab-0'} aria-controls={'quest-tabpanel-0'}/>
            <Tab label={'Categories'} id={'quest-tab-1'} aria-controls={'quest-tabpanel-1'}/>
            <Tab label={'Tags'} id={'quest-tab-2'} aria-controls={'quest-tabpanel-2'}/>
          </Tabs>
        </Box>

        {tabIndex === 0 && (
          selectedQuest === null
            ? <Typography>
                Please select a quest on the left.<br/>
                If there are no quests, then consider making one.
              </Typography>
            : <Stack spacing={2}>

                {/* Quest Identity */}
                <BoardSectionCard title={'Quest'}>
                  <Stack spacing={1.5}>
                    <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'}>
                      <Box sx={{ width: 180, flexShrink: 0 }}>
                        <KeyTextField
                          value={selectedQuest.key}
                          onChange={(input) => patchQuest({ key: input })}
                          takenKeys={RowIdentities.otherKeys(QUEST_IDENTITY, quests, selectedQuestIndex)}
                        />
                      </Box>
                      <TextField
                        variant={'outlined'}
                        label={'Name'}
                        value={selectedQuest.name}
                        onChange={event => patchQuest({ name: event.target.value })}
                        size={'small'}
                        fullWidth
                      />
                    </Stack>
                    <TextField
                      variant={'outlined'}
                      label={'Unknown Hint'}
                      value={selectedQuest.unknownHint}
                      onChange={event => patchQuest({ unknownHint: event.target.value })}
                      size={'small'}
                      fullWidth
                    />
                    <TextField
                      variant={'outlined'}
                      label={'Overview'}
                      value={selectedQuest.overview}
                      onChange={event => patchQuest({ overview: event.target.value })}
                      size={'small'}
                      multiline
                      fullWidth
                      rows={6}
                    />
                  </Stack>
                </BoardSectionCard>

                {/* Classification */}
                <BoardSectionCard title={'Classification'}>
                  <Stack spacing={1.5}>
                    <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'} flexWrap={'wrap'} useFlexGap>
                      <FormControl size={'small'} sx={{ minWidth: 200 }}>
                        <InputLabel>Category</InputLabel>
                        <Select
                          value={selectedQuest.categoryKey}
                          label={'Category'}
                          onChange={event => patchQuest({ categoryKey: event.target.value })}
                        >
                          {categories.map((category, index) => (
                            <MenuItem key={`${category.key}-${index}`} value={category.key}>
                              {`[${category.key}]: ${category.name}`}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                      <TextField
                        type={'number'}
                        label={'Rec. Level'}
                        variant={'outlined'}
                        size={'small'}
                        value={selectedQuest.recommendedLevel ?? 0}
                        onChange={event => patchQuest({ recommendedLevel: Math.max(0, parseInt(event.target.value) || 0) })}
                        sx={{ width: 110 }}
                      />
                      <Tooltip title={'Manage categories'}>
                        <IconButton
                          size={'small'}
                          color={'success'}
                          onClick={() => setTabIndex(1)}
                        >
                          <Edit fontSize={'small'}/>
                          <Category fontSize={'small'}/>
                        </IconButton>
                      </Tooltip>
                    </Stack>

                    <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'}>
                      <Autocomplete<OmniTag, true>
                        multiple
                        size={'small'}
                        fullWidth
                        options={tags.filter(t => t.name !== '' && !t.name.startsWith('=='))}
                        getOptionKey={(option) => option.key}
                        getOptionLabel={(option) => `${option.key}: ${option.name}`}
                        isOptionEqualToValue={(a, b) => a.key === b.key}
                        value={selectedTagObjects}
                        onChange={(_, newValue) => handleTagsChange(newValue)}
                        disableCloseOnSelect
                        slotProps={{ chip: { size: 'small' } }}
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            size={'small'}
                            label={'Tags'}
                            placeholder={applicableTags.length === 0 ? 'None assigned' : ''}
                          />
                        )}
                      />
                      <Tooltip title={'Manage tags'}>
                        <IconButton
                          size={'small'}
                          color={'secondary'}
                          onClick={() => setTabIndex(2)}
                        >
                          <Edit fontSize={'small'}/>
                          <Style fontSize={'small'}/>
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </BoardSectionCard>

                {/* Objectives */}
                <BoardSectionCard
                  title={'Objectives'}
                  actions={
                    <Tooltip title={'Add objective'}>
                      <IconButton
                        size={'small'}
                        color={'success'}
                        onClick={() => handleAddNewObjective(objectives.length)}
                      >
                        <Add/>
                      </IconButton>
                    </Tooltip>
                  }
                >
                  <Stack spacing={0}>
                    {objectives.map((objective, idx) =>
                    {
                      const isExpanded = expandedObjectiveIdx === idx;

                      return (
                        <Accordion
                          key={idx}
                          expanded={isExpanded}
                          onChange={() => setExpandedObjectiveIdx(isExpanded ? null : idx)}
                          disableGutters
                          elevation={0}
                          sx={{
                            border: '1px solid',
                            borderColor: 'divider',
                            '&:not(:first-of-type)': { borderTop: 0 },
                            '&::before': { display: 'none' },
                          }}
                        >
                          <AccordionSummary
                            expandIcon={<ExpandMore/>}
                            sx={{ minHeight: 44 }}
                          >
                            <Stack
                              direction={'row'}
                              spacing={0.75}
                              alignItems={'center'}
                              sx={{ flex: 1, minWidth: 0, mr: 1 }}
                            >
                              <Typography
                                variant={'body2'}
                                color={'text.secondary'}
                                sx={{ fontFamily: 'monospace', flexShrink: 0 }}
                              >
                                {objective.key}
                              </Typography>
                              <Typography variant={'body2'} noWrap sx={{ flex: 1, minWidth: 0 }}>
                                {objective.description}
                              </Typography>
                              <Chip
                                label={objective.type}
                                size={'small'}
                                variant={'outlined'}
                                sx={{ flexShrink: 0 }}
                              />
                              <Tooltip title={'Move up'}>
                                <span>
                                  <IconButton
                                    size={'small'}
                                    disabled={idx === 0}
                                    onClick={e =>
                                    {
                                      e.stopPropagation();
                                      handleMoveObjectiveUp(idx);
                                    }}
                                  >
                                    <ArrowUpward fontSize={'small'}/>
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title={'Move down'}>
                                <span>
                                  <IconButton
                                    size={'small'}
                                    disabled={idx === objectives.length - 1}
                                    onClick={e =>
                                    {
                                      e.stopPropagation();
                                      handleMoveObjectiveDown(idx);
                                    }}
                                  >
                                    <ArrowDownward fontSize={'small'}/>
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title={'Clone objective'}>
                                <IconButton
                                  size={'small'}
                                  onClick={e =>
                                  {
                                    e.stopPropagation();
                                    handleCloneObjective(idx);
                                  }}
                                >
                                  <ContentCopy fontSize={'small'}/>
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={'Delete objective'}>
                                <IconButton
                                  size={'small'}
                                  color={'error'}
                                  onClick={e =>
                                  {
                                    e.stopPropagation();
                                    handleDeleteObjective(idx);
                                  }}
                                >
                                  <DeleteOutline fontSize={'small'}/>
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </AccordionSummary>

                          <AccordionDetails sx={{ pt: 1.5, pb: 2, px: 2 }}>
                            <Stack spacing={2}>
                              <Stack direction={'row'} spacing={2} alignItems={'center'} flexWrap={'wrap'} useFlexGap>
                                <Box sx={{ width: 220, flexShrink: 0 }}>
                                  <KeyTextField
                                    value={objective.key}
                                    onChange={(input) => patchObjective(idx, { key: input })}
                                    normalize={CLEAN_KEY_LISTS.objectives.normalize}
                                    takenKeys={otherObjectiveKeys(objectives, idx)}
                                    warning={objectiveKeyWarning(objective.key)}
                                  />
                                </Box>

                                <FormControl size={'small'} sx={{ minWidth: 160 }}>
                                  <InputLabel>Objective Type</InputLabel>
                                  <Select
                                    value={objective.type}
                                    label={'Objective Type'}
                                    onChange={event =>
                                      patchObjective(idx, { type: event.target.value as OmniObjectiveType })
                                    }
                                  >
                                    {Object.keys(OmniObjectiveType).map(k => (
                                      <MenuItem key={k} value={k}>{k}</MenuItem>
                                    ))}
                                  </Select>
                                </FormControl>

                                <ToggleButtonGroup
                                  exclusive
                                  size={'small'}
                                  value={objective.hiddenByDefault ? 'hidden' : 'visible'}
                                  onChange={(_, val) =>
                                  {
                                    if (val !== null) patchObjective(idx, { hiddenByDefault: val === 'hidden' });
                                  }}
                                >
                                  <ToggleButton value={'visible'} color={'success'}>
                                    <Visibility fontSize={'small'}/>
                                    <Typography variant={'caption'} sx={{ ml: 0.5 }}>Visible</Typography>
                                  </ToggleButton>
                                  <ToggleButton value={'hidden'} color={'error'}>
                                    <VisibilityOff fontSize={'small'}/>
                                    <Typography variant={'caption'} sx={{ ml: 0.5 }}>Hidden</Typography>
                                  </ToggleButton>
                                </ToggleButtonGroup>

                                <ToggleButtonGroup
                                  exclusive
                                  size={'small'}
                                  value={objective.isOptional ? 'optional' : 'required'}
                                  onChange={(_, val) =>
                                  {
                                    if (val !== null) patchObjective(idx, { isOptional: val === 'optional' });
                                  }}
                                >
                                  <ToggleButton value={'required'} color={'warning'}>
                                    <Block fontSize={'small'}/>
                                    <Typography variant={'caption'} sx={{ ml: 0.5 }}>Required</Typography>
                                  </ToggleButton>
                                  <ToggleButton value={'optional'} color={'success'}>
                                    <AddTask fontSize={'small'}/>
                                    <Typography variant={'caption'} sx={{ ml: 0.5 }}>Optional</Typography>
                                  </ToggleButton>
                                </ToggleButtonGroup>
                              </Stack>

                              <TextField
                                variant={'outlined'}
                                label={'Description'}
                                size={'small'}
                                fullWidth
                                value={objective.description}
                                onChange={event => patchObjective(idx, { description: event.target.value })}
                              />

                              <BoardSectionCard title={'State Logs'} collapsible defaultExpanded={false} density={'compact'}>
                                <ObjectiveLogs
                                  logs={objective.logs}
                                  updateObjectiveLogsFunc={(updatedLogs) => patchObjective(idx, { logs: updatedLogs })}
                                />
                              </BoardSectionCard>

                              <BoardSectionCard title={'Fulfillment Data'} density={'compact'}>
                                <ObjectiveFulfillmentData
                                  fulfillmentData={objective.fulfillment}
                                  fulfillmentType={objective.type}
                                  updateIndiscriminateFunc={(data) =>
                                    patchObjective(idx, { fulfillment: { ...objective.fulfillment, indiscriminate: data } })
                                  }
                                  updateDestinationFunc={(data) =>
                                    patchObjective(idx, { fulfillment: { ...objective.fulfillment, destination: data } })
                                  }
                                  updateFetchFunc={(data) =>
                                    patchObjective(idx, { fulfillment: { ...objective.fulfillment, fetch: data } })
                                  }
                                  updateSlayFunc={(data) =>
                                    patchObjective(idx, { fulfillment: { ...objective.fulfillment, slay: data } })
                                  }
                                  updateQuestFunc={(data) =>
                                    patchObjective(idx, { fulfillment: { ...objective.fulfillment, quest: data } })
                                  }
                                />
                              </BoardSectionCard>
                            </Stack>
                          </AccordionDetails>
                        </Accordion>
                      );
                    })}
                  </Stack>
                </BoardSectionCard>

              </Stack>
        )}

        {tabIndex === 1 && (
          <Stack direction={'row'} spacing={2} sx={{ height: '100%' }}>
            <Box sx={{ width: 280, flexShrink: 0 }}>
              <BoardSectionCard title={'Categories'} density={'compact'}>
                <div
                  ref={categoryListWrapperRef}
                  tabIndex={0}
                  role={'listbox'}
                  onKeyDown={categoryTools.onListKeyDown}
                  style={{ ...SELF_DRAWN_ROWS_STYLE, cursor: 'context-menu' }}
                >
                  <List dense disablePadding>
                    {categories.map((category, index) => (
                      <ListItem key={`${category.key}-${index}`} disablePadding data-row-index={index}>
                        <ListItemButton
                          selected={categoryTools.isSelected(index)}
                          onMouseDown={(event) =>
                          {
                            // keep keyboard focus on the list, so Del, the arrows and the copy keys keep working.
                            event.preventDefault();
                          }}
                          onClick={(event) => categoryTools.onRowClick(index, event)}
                          onContextMenu={(event) => categoryTools.onRowContextMenu(index, event)}
                          sx={dragRowSx(categoryDrag, index, categories.length)}
                        >
                          <RowGrip {...categoryDrag.gripProps(index)}/>
                          <ListItemText primary={category.name} secondary={category.key}/>
                        </ListItemButton>
                      </ListItem>
                    ))}
                  </List>
                </div>
                <RowToolsMenu {...categoryTools.menu}/>
                <RowToolsBar {...categoryTools.bar}/>
              </BoardSectionCard>
            </Box>

            {selectedCategory !== null && (
              <Stack spacing={2} sx={{ flex: 1 }}>
                <BoardSectionCard title={'Category'}>
                  <Stack spacing={2}>
                    <Tooltip title={'Modifying the key will require updating quests associated with this category.'}>
                      <div>
                        <KeyTextField
                          value={selectedCategory.key}
                          onChange={handleCategoryKeyOnChangeEvent}
                          takenKeys={RowIdentities.otherKeys(CATEGORY_IDENTITY, categories, selectedCategoryIndex)}
                        />
                      </div>
                    </Tooltip>
                    <TextField
                      variant={'outlined'}
                      label={'Name'}
                      value={selectedCategory.name}
                      onChange={handleCategoryNameOnChangeEvent}
                      size={'small'}
                      fullWidth
                    />
                    <IconIndexField
                      value={selectedCategory.iconIndex ?? 0}
                      onChange={handleCategoryIconIndexOnChangeEvent}
                    />
                  </Stack>
                </BoardSectionCard>
              </Stack>
            )}
          </Stack>
        )}

        {tabIndex === 2 && (
          <Stack direction={'row'} spacing={2} sx={{ height: '100%' }}>
            <Box sx={{ width: 280, flexShrink: 0 }}>
              <BoardSectionCard title={'Tags'} density={'compact'}>
                <div
                  ref={tagListWrapperRef}
                  tabIndex={0}
                  role={'listbox'}
                  onKeyDown={tagTools.onListKeyDown}
                  style={{ ...SELF_DRAWN_ROWS_STYLE, cursor: 'context-menu' }}
                >
                  <List dense disablePadding>
                    {tags.map((tag, index) => (
                      <ListItem key={`${tag.key}-${index}`} disablePadding data-row-index={index}>
                        <ListItemButton
                          selected={tagTools.isSelected(index)}
                          onMouseDown={(event) =>
                          {
                            // keep keyboard focus on the list, so Del, the arrows and the copy keys keep working.
                            event.preventDefault();
                          }}
                          onClick={(event) => tagTools.onRowClick(index, event)}
                          onContextMenu={(event) => tagTools.onRowContextMenu(index, event)}
                          sx={dragRowSx(tagDrag, index, tags.length)}
                        >
                          <RowGrip {...tagDrag.gripProps(index)}/>
                          <ListItemText primary={tag.name} secondary={tag.key}/>
                        </ListItemButton>
                      </ListItem>
                    ))}
                  </List>
                </div>
                <RowToolsMenu {...tagTools.menu}/>
                <RowToolsBar {...tagTools.bar}/>
              </BoardSectionCard>
            </Box>

            {selectedTag !== null && (
              <Stack spacing={2} sx={{ flex: 1 }}>
                <BoardSectionCard title={'Tag'}>
                  <Stack spacing={2}>
                    <Tooltip title={'Modifying the key will require updating quests associated with this tag.'}>
                      <div>
                        <KeyTextField
                          value={selectedTag.key}
                          onChange={handleTagKeyOnChangeEvent}
                          takenKeys={RowIdentities.otherKeys(TAG_IDENTITY, tags, selectedTagIndex)}
                        />
                      </div>
                    </Tooltip>
                    <TextField
                      variant={'outlined'}
                      label={'Name'}
                      value={selectedTag.name}
                      onChange={handleTagNameOnChangeEvent}
                      size={'small'}
                      fullWidth
                    />
                    <IconIndexField
                      value={selectedTag.iconIndex ?? 0}
                      onChange={handleTagIconIndexOnChangeEvent}
                    />
                  </Stack>
                </BoardSectionCard>
              </Stack>
            )}
          </Stack>
        )}
      </EditorBoardSplitLayout>
    </Box>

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

export default QuestBoard;
