import { ChangeEvent, useCallback, useRef, useState } from 'react';
import { Alert, Box, Snackbar, Tab, Tabs, TextField } from '@mui/material';
import { Face as FaceIcon } from '@mui/icons-material';
import { MuiSnackbarSeverity, MuiSnackbarVariant } from '@core/enums/MuiSnackbar.ts';
import DatabaseFilenames from '@core/enums/DatabaseFilenames.ts';
import { RPG_ActorDomainModel } from '@core/domain/entities/RPG_ActorDomainModel.ts';
import { BoardEmptyState } from '@presentation/components/board/BoardEmptyState.tsx';
import EditorBoardSplitLayout from '@presentation/components/board/EditorBoardSplitLayout.tsx';
import {
  type VirtualizedSidebarRow,
  VirtualizedSidebarList,
  virtualizedSidebarColumnWidth,
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { useBoardActions } from '@presentation/context/board-actions.context.tsx';
import { useProjectPath } from '@presentation/context/project-path.context.tsx';
import { useActors } from '@presentation/context/resources/actors.context.tsx';
import { useClasses } from '@presentation/context/resources/classes.context.tsx';
import { useLevelConfig } from '@presentation/context/resources/level.context.tsx';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import { HttpMapEditorApi } from '@mapEditor/core/api/MapEditorApi.ts';
import { PluginHeaderStore } from '@mapEditor/core/commands/pluginHeaders/PluginHeaderLibrary.ts';
import {
  EditorEnvironmentProvider,
  type HandBuiltEditorEnvironment,
} from '@mapEditor/views/commandEditors/editorEnvironment.tsx';
import { ActorLevels } from '@services/actors/ActorLevels.ts';
import { BLANK_ACTOR_ROW } from '@services/rows/RowClear.ts';
import { NUMBERED } from '@services/rows/RowIdentity.ts';
import { patchAt } from '@services/utils/patchAt.ts';
import { getJmzHttpApiBase } from '../../../constants/jmzHttpApiBase.ts';
import { ActorAllyTab } from '@boards/actors/ActorAllyTab.tsx';
import { ActorCard } from '@boards/actors/ActorCard.tsx';
import { ActorGearTab } from '@boards/actors/ActorGearTab.tsx';
import { ActorGrowthTab } from '@boards/actors/ActorGrowthTab.tsx';
import { ActorProfileTab } from '@boards/actors/ActorProfileTab.tsx';
import { type ActorTabProps } from '@boards/actors/actorTabProps.ts';

const noteFieldSx = { '& .MuiInputBase-input': { fontFamily: 'monospace' } };

const listColumnWidth = virtualizedSidebarColumnWidth(
  VIRTUALIZED_SIDEBAR_DEFAULT_ICON_ROW_PX,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
);

/**
 * The tabs, in order.
 */
const TAB_LABELS = [ 'Profile', 'Growth', 'Gear & Traits', 'Ally', 'Note' ];

/**
 * Builds what the face gallery, the sprite and battler pickers and the profile preview run on: the project's server,
 * for its image lists and addresses. Plugin headers are never read here, so their store stays empty.
 * @returns {HandBuiltEditorEnvironment} The environment.
 */
const createActorsEnvironment = (): HandBuiltEditorEnvironment =>
{
  return {
    api: new HttpMapEditorApi({ apiBase: getJmzHttpApiBase(), clientId: 'data-editor' }),
    headers: new PluginHeaderStore(),
  };
};

/**
 * The Actors board: every actor in Actors.json, with the card for the one selected above five tabs. Fields RPG Maker
 * stores are edited directly; every tag lives only in the note, where each control reads it and writes it back, so
 * the Note tab and the controls always agree, and an actor nobody touches saves exactly as it loaded.
 * @returns {React.JSX.Element} The board.
 */
const ActorsBoard = () =>
{
  const { data: actors, setData, save, reload, loading, hasUnsavedEdits } = useActors();
  const { data: classes, byId: classesById } = useClasses();
  const { levelConfig } = useLevelConfig();
  const { rmmzDataPath } = useProjectPath();

  // one environment for as long as the board is open, so the pictures' lists load once rather than on every draw.
  const [ environment ] = useState(createActorsEnvironment);
  const [ selectedIndex, setSelectedIndex ] = useState<number>(0);
  const [ tabIndex, setTabIndex ] = useState(0);
  const [ isSaving, setIsSaving ] = useState(false);
  const [ snackbar, setSnackbar ] = useState<{
    open: boolean;
    message: string;
    severity: MuiSnackbarSeverity;
    variant: MuiSnackbarVariant;
  }>({ open: false, message: '', severity: MuiSnackbarSeverity.Success, variant: MuiSnackbarVariant.Filled });

  const listWrapperRef = useRef<HTMLDivElement>(null);

  const selectedActor = actors[ selectedIndex ] ?? null;

  const getRow = useCallback((index: number): VirtualizedSidebarRow =>
  {
    const actor = actors[ index ];
    if (!actor)
    {
      return { type: 'spacer' };
    }

    return {
      type: 'item',
      label: `${actor.id}: ${actor.name}`,
      title: actor.name,
    };
  }, [ actors ]);

  const patch = useCallback((partial: Partial<RPG_ActorDomainModel>) =>
  {
    if (selectedActor === null)
    {
      return;
    }

    // change the actor as it stands in the list right now, not as it stood when the board last drew.
    setData((prev) => patchAt(prev, selectedIndex, partial));
  }, [ selectedActor, selectedIndex, setData ]);

  const writeNote = useCallback((note: string) =>
  {
    // a control that leaves the note as it was has changed nothing, so Save stays dark.
    if (selectedActor === null || note === selectedActor.note)
    {
      return;
    }

    patch({ note });
  }, [ selectedActor, patch ]);

  const handleSave = async () =>
  {
    setIsSaving(true);
    try
    {
      await save(actors);
      setSnackbar({ open: true, message: 'Actors saved.', severity: MuiSnackbarSeverity.Success, variant: MuiSnackbarVariant.Filled });
    }
    catch
    {
      setSnackbar({ open: true, message: 'Failed to save actors.', severity: MuiSnackbarSeverity.Error, variant: MuiSnackbarVariant.Filled });
    }
    finally
    {
      setIsSaving(false);
    }
  };

  const handleReload = async () =>
  {
    await reload();
    setSnackbar({ open: true, message: 'Actors reloaded.', severity: MuiSnackbarSeverity.Info, variant: MuiSnackbarVariant.Filled });
  };

  // the file can be read again whenever it is idle, but only saved while it holds edits.
  const canReload = !loading && !isSaving && !!rmmzDataPath;
  const canSave = canReload && hasUnsavedEdits;

  // add, clone, delete, copy and paste whole actors like any other edit, saved the normal way.
  const rowTools = useListRows({
    listId: DatabaseFilenames.Actors,
    identity: NUMBERED,
    rows: actors,
    edit: setData,
    toRow: (actor) => actor.toRmmz(),
    fromRow: (row) => new RPG_ActorDomainModel(row),
    blankRow: () => BLANK_ACTOR_ROW,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify: (message, severity) => setSnackbar({ open: true, message, severity, variant: MuiSnackbarVariant.Filled }),
    urlParam: 'actorId',
  });

  const sidebar = (
    <VirtualizedSidebarList
      itemCount={actors.length}
      itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
      listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
      labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
      selectedIndex={selectedIndex}
      getRow={getRow}
      onSelectIndex={setSelectedIndex}
      listWrapperRef={listWrapperRef}
      fillContainer
      searchable
      searchLabel={'Search actors'}
      rowTools={rowTools}
    />
  );

  useBoardActions({ onSave: handleSave, canSave, isSaving, onReload: handleReload, canReload });

  if (!selectedActor)
  {
    return (
      <EditorBoardSplitLayout sidebarColumnWidth={listColumnWidth} sidebar={sidebar}>
        <BoardEmptyState
          icon={<FaceIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
          message={'Select an actor from the list.'}
        />
      </EditorBoardSplitLayout>
    );
  }

  const actorClass = classesById.get(selectedActor.classId) ?? null;
  const className = actorClass === null
    ? `Class ${selectedActor.classId} (missing)`
    : actorClass.name;
  const maxLevel = levelConfig === null
    ? null
    : ActorLevels.maxLevel(selectedActor.maxLevel, levelConfig.defaultBeyondMaxLevel);

  // a new actor, or the same one replaced wholesale by a paste or a clear, starts every typed field over.
  const rowKey = `${selectedActor.id}:${rowTools.rowRevision}`;
  const tabProps: ActorTabProps = { actor: selectedActor, actorClass, patch, writeNote };

  return (
    <EditorEnvironmentProvider environment={environment}>
      <EditorBoardSplitLayout sidebarColumnWidth={listColumnWidth} sidebar={sidebar}>

        <Box sx={{ px: 2, pt: 2 }}>
          <ActorCard actor={selectedActor} className={className} maxLevel={maxLevel}/>
        </Box>

        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 1 }}>
          <Tabs value={tabIndex} onChange={(_, value: number) => setTabIndex(value)}>
            {TAB_LABELS.map((label, index) => (
              <Tab key={label} label={label} id={`actor-tab-${index}`} aria-controls={`actor-tabpanel-${index}`}/>
            ))}
          </Tabs>
        </Box>

        {tabIndex === 0 && (
          <Box sx={{ p: 2 }}>
            <ActorProfileTab key={rowKey} {...tabProps}/>
          </Box>
        )}

        {tabIndex === 1 && (
          <Box sx={{ p: 2 }}>
            <ActorGrowthTab {...tabProps} classes={classes} maxLevel={maxLevel} revision={rowTools.rowRevision}/>
          </Box>
        )}

        {tabIndex === 2 && (
          <Box sx={{ p: 2 }}>
            <ActorGearTab {...tabProps}/>
          </Box>
        )}

        {tabIndex === 3 && (
          <Box sx={{ p: 2 }}>
            <ActorAllyTab {...tabProps}/>
          </Box>
        )}

        {tabIndex === 4 && (
          <Box sx={{ p: 2, height: '100%', boxSizing: 'border-box' }}>
            <TextField
              label={'Note'}
              value={selectedActor.note}
              onChange={(event: ChangeEvent<HTMLInputElement>) => patch({ note: event.target.value })}
              multiline
              fullWidth
              minRows={20}
              sx={noteFieldSx}
            />
          </Box>
        )}

        <Snackbar
          open={snackbar.open}
          autoHideDuration={3000}
          onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
        >
          <Alert
            severity={snackbar.severity}
            variant={snackbar.variant}
            onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>
      </EditorBoardSplitLayout>
    </EditorEnvironmentProvider>
  );
};

export default ActorsBoard;
