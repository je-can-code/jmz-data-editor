import { useMemo, useRef, useState } from 'react';
import { Stack, TextField } from '@mui/material';
import KeyTextField from '@components/core/KeyTextField.tsx';
import EditorBoardSplitLayout from '@presentation/components/board/EditorBoardSplitLayout.tsx';
import { BoardNotice } from '@presentation/components/board/BoardNotice.tsx';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import {
  VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE,
  VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH,
  VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT,
  VirtualizedSidebarList,
  VirtualizedSidebarListRegion,
} from '@presentation/components/board/VirtualizedSidebarList.tsx';
import type { VirtualizedSidebarRow } from '@presentation/components/board/VirtualizedSidebarList.tsx';
import { useBoardActions } from '@presentation/context/board-actions.context.tsx';
import { useDifficultyConfig } from '@presentation/context/resources/difficulty.context.tsx';
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import DifficultyStatesSection from '@boards/difficulty/DifficultyStatesSection.tsx';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { hydrateLayer } from '@core/domain/valueObjects/difficulty-config.ts';
import type { DifficultyLayer } from '@core/domain/valueObjects/difficulty-config.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';

/**
 * How the list tools know a layer: by its key.
 */
const LAYER_IDENTITY = keyedByKey<DifficultyLayer>();

/**
 * Editor board for `config.difficulty.json` — the layers a player stacks to reshape a playthrough.
 *
 * A layer's effects live on two states, one every party member carries and one every enemy carries
 * while the layer is enabled, so this board edits the name and those two states. Everything else a
 * layer carries (cost, access flags, affix biasing) rides through untouched on save rather than being
 * rebuilt from what the UI happens to know about.
 */
const DifficultyBoard = () =>
{
  const {
    difficultyConfig,
    setConfig,
    save,
    reload,
    loading,
    hasUnsavedEdits,
  } = useDifficultyConfig();

  const [ isSaving, setIsSaving ] = useState(false);
  const [ selectedIndex, setSelectedIndex ] = useState(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();

  const layers = useMemo(() =>
  {
    return difficultyConfig ?? [];
  }, [ difficultyConfig ]);

  // add, clone, delete, move, copy and paste layers, with the selected layer kept in the address bar. a new layer
  // starts from the file's defaults: free, not enabled, locked and shown.
  const rowTools = useListRows<DifficultyLayer, DifficultyLayer>({
    listId: `${ConfigFilenames.Difficulty}#layers`,
    listLabel: 'Difficulty layers',
    identity: LAYER_IDENTITY,
    rows: layers,
    edit: (update) => setConfig(prev => update(prev ?? layers)),
    toRow: (layer) => layer,
    fromRow: (row) => row,
    blankRow: () => hydrateLayer({}, 0),
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: 'newLayer',
    urlParam: 'layerKey',
  });

  const selectedLayer = useMemo(() =>
  {
    return layers[ selectedIndex ] ?? null;
  }, [ layers, selectedIndex ]);

  /**
   * Replaces the selected layer, leaving every other layer exactly as loaded.
   * @param {DifficultyLayer} next The edited layer.
   */
  const updateSelectedLayer = (next: DifficultyLayer) =>
  {
    setConfig(prev =>
    {
      const source = prev ?? layers;

      return source.map((layer, index) => (index === selectedIndex
        ? next
        : layer));
    });
  };

  /**
   * Applies a partial edit to the selected layer.
   *
   * Spreads the layer rather than naming its fields: this board reads a handful of them and the file
   * carries a dozen more, so rebuilding the object by hand would drop everything the UI does not yet
   * know about, silently, on the first save.
   * @param {Partial<DifficultyLayer>} partial The fields being changed.
   */
  const patchSelectedLayer = (partial: Partial<DifficultyLayer>) =>
  {
    if (selectedLayer === null)
    {
      return;
    }

    updateSelectedLayer({
      ...selectedLayer,
      ...partial,
    });
  };

  const handleSave = async () =>
  {
    if (difficultyConfig === null)
    {
      return;
    }

    setIsSaving(true);
    try
    {
      await save(difficultyConfig);
    }
    finally
    {
      setIsSaving(false);
    }
  };

  const handleReload = async () =>
  {
    await reload();
  };

  const canSave = loading === false && hasUnsavedEdits;
  const canReload = loading === false;

  useBoardActions({
    onSave: handleSave,
    canSave,
    isSaving,
    onReload: handleReload,
    canReload,
  });

  /**
   * Resolves one sidebar row, showing the layer's own icon beside its name.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow}
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const layer = layers[ index ];

    if (layer === undefined)
    {
      return { type: 'spacer' };
    }

    // an unnamed layer still has to be findable, and its key is the only thing guaranteed present.
    const label = layer.name.trim() === ''
      ? layer.key
      : layer.name;

    return {
      type: 'item',
      label,
      iconIndex: layer.iconIndex,
    };
  };

  return (
    <EditorBoardSplitLayout
      sidebarColumnWidth={'320px'}
      sidebar={
        <VirtualizedSidebarListRegion>
          <VirtualizedSidebarList
            itemCount={layers.length}
            itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
            listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
            labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
            selectedIndex={selectedIndex}
            getRow={getRow}
            onSelectIndex={setSelectedIndex}
            listWrapperRef={listWrapperRef}
            fillContainer
            searchable
            searchLabel={'Search layers'}
            rowTools={rowTools}
          />
        </VirtualizedSidebarListRegion>
      }
    >
      {selectedLayer === null
        ? null
        : (
          <Stack spacing={2} sx={{ p: 2, maxWidth: 900, overflow: 'auto' }}>
            <BoardSectionCard title={'Identity'} subtitle={'What the player sees in the difficulty menu'}>
              <Stack spacing={1.5}>
                <KeyTextField
                  value={selectedLayer.key}
                  onChange={value => patchSelectedLayer({ key: value })}
                  takenKeys={RowIdentities.otherKeys(LAYER_IDENTITY, layers, selectedIndex)}
                />
                <TextField
                  label={'Name'}
                  size={'small'}
                  fullWidth
                  value={selectedLayer.name}
                  onChange={event => patchSelectedLayer({ name: event.target.value })}
                />
              </Stack>
            </BoardSectionCard>

            <DifficultyStatesSection
              layer={selectedLayer}
              onChange={patchSelectedLayer}
            />
          </Stack>
        )}
      <BoardNotice notice={notice} onClose={close}/>
    </EditorBoardSplitLayout>
  );
};

export default DifficultyBoard;
