import { useMemo, useRef, useState } from 'react';
import { Stack, TextField, Typography } from '@mui/material';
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
import KeyTextField from '@components/core/KeyTextField.tsx';
import { useBoardActions } from '@presentation/context/board-actions.context.tsx';
import { useNotetagLinesConfig } from '@presentation/context/resources/notetag-lines.context.tsx';
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { createNotetagLine, NEW_LINE_KEY } from '@core/domain/valueObjects/notetag-lines-config.ts';
import type { NotetagLineTemplate } from '@core/domain/valueObjects/notetag-lines-config.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';

/**
 * How the list tools know a line: by its key.
 */
const LINE_IDENTITY = keyedByKey<NotetagLineTemplate>();

/**
 * Editor board for `config.notetag-lines.json` — the sentence each effect reads as, wherever the game lists what a
 * state does.
 *
 * The words are the author's and the numbers are the game's, so each line is a key and a sentence and nothing
 * else: the game fills in every token when it draws the line, which is why a rebalance never needs a visit here.
 */
const NotetagLinesBoard = () =>
{
  const {
    notetagLinesConfig,
    setConfig,
    save,
    reload,
    loading,
    hasUnsavedEdits,
  } = useNotetagLinesConfig();

  const [ isSaving, setIsSaving ] = useState(false);
  const [ selectedIndex, setSelectedIndex ] = useState(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();

  const lines = useMemo(() =>
  {
    return notetagLinesConfig ?? [];
  }, [ notetagLinesConfig ]);

  // add, clone, delete, move, copy and paste lines, with the selected line kept in the address bar.
  const rowTools = useListRows<NotetagLineTemplate, NotetagLineTemplate>({
    listId: `${ConfigFilenames.NotetagLines}#lines`,
    listLabel: 'Tag lines',
    identity: LINE_IDENTITY,
    rows: lines,
    edit: (update) => setConfig(prev => update(prev ?? lines)),
    toRow: (line) => line,
    fromRow: (row) => row,
    blankRow: createNotetagLine,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: NEW_LINE_KEY,
    urlParam: 'lineKey',
  });

  const selectedLine = useMemo(() =>
  {
    return lines[ selectedIndex ] ?? null;
  }, [ lines, selectedIndex ]);

  /**
   * Applies a partial edit to the selected line, leaving every other line exactly as loaded.
   * @param {Partial<NotetagLineTemplate>} partial The fields being changed.
   */
  const patchSelectedLine = (partial: Partial<NotetagLineTemplate>) =>
  {
    if (selectedLine === null)
    {
      return;
    }

    setConfig(prev =>
    {
      const source = prev ?? lines;

      return source.map((line, index) => (index === selectedIndex
        ? { ...line, ...partial }
        : line));
    });
  };

  const handleSave = async () =>
  {
    if (notetagLinesConfig === null)
    {
      return;
    }

    setIsSaving(true);
    try
    {
      await save(notetagLinesConfig);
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
   * Resolves one sidebar row, named by the line's key.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow}
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const line = lines[ index ];

    if (line === undefined)
    {
      return { type: 'spacer' };
    }

    return {
      type: 'item',
      label: line.key,
    };
  };

  return (
    <EditorBoardSplitLayout
      sidebarColumnWidth={'320px'}
      sidebar={
        <VirtualizedSidebarListRegion>
          <VirtualizedSidebarList
            itemCount={lines.length}
            itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
            listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
            labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
            selectedIndex={selectedIndex}
            getRow={getRow}
            onSelectIndex={setSelectedIndex}
            listWrapperRef={listWrapperRef}
            fillContainer
            searchable
            searchLabel={'Search lines'}
            rowTools={rowTools}
          />
        </VirtualizedSidebarListRegion>
      }
    >
      <Stack spacing={2} sx={{ p: 2, maxWidth: 900, overflow: 'auto' }}>
        {selectedLine === null
          ? null
          : (
            <BoardSectionCard title={'Line'} subtitle={'How this effect reads wherever the game lists it'}>
              <Stack spacing={1.5}>
                <KeyTextField
                  value={selectedLine.key}
                  onChange={value => patchSelectedLine({ key: value })}
                  takenKeys={RowIdentities.otherKeys(LINE_IDENTITY, lines, selectedIndex)}
                />
                <TextField
                  label={'Words'}
                  size={'small'}
                  fullWidth
                  multiline
                  rows={2}
                  value={selectedLine.template}
                  onChange={event => patchSelectedLine({ template: event.target.value })}
                />
                <Typography variant={'caption'} color={'text.secondary'}>
                  {'{value}'} is the number, colored by whether it helps or hurts whoever carries it. Every other
                  word in braces is filled in from the effect itself, so it always matches the game. Leave the words
                  empty and the effect says nothing at all.
                </Typography>
              </Stack>
            </BoardSectionCard>
          )}
      </Stack>
      <BoardNotice notice={notice} onClose={close}/>
    </EditorBoardSplitLayout>
  );
};

export default NotetagLinesBoard;
