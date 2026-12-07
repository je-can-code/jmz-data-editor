import { type ChangeEvent, useRef, useState } from 'react';
import {
  Box,
  Grid,
  MenuItem,
  TextField,
} from '@mui/material';
import { SwapHoriz } from '@mui/icons-material';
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
import { useBoardNotice } from '@presentation/hooks/useBoardNotice.ts';
import { useListRows } from '@presentation/hooks/useListRows.ts';
import ConfigFilenames from '@core/enums/ConfigFilenames.ts';
import { CLEAN_KEY_LISTS } from '@services/rows/KeyNormalizers.ts';
import { keyedByKey, RowIdentities } from '@services/rows/RowIdentity.ts';

import KnowledgeExchange = Proficiency.KnowledgeExchange;
import KnowledgeTag = Proficiency.KnowledgeTag;

/**
 * How the list tools know an exchange: by its key, which the event performing the trade names.
 */
const EXCHANGE_IDENTITY = keyedByKey<KnowledgeExchange>();

// the three datastores an exchange can hand something over from.
const OUTPUT_TYPES = [
  {
    value: 'i',
    label: 'Item',
  },
  {
    value: 'w',
    label: 'Weapon',
  },
  {
    value: 'a',
    label: 'Armor',
  },
];

/**
 * The properties required to author what knowledge can be traded for.
 */
type KnowledgeExchangesTabProps = {
  /** The exchanges as they currently stand. */
  exchanges: KnowledgeExchange[];
  /** Called with the full replacement list whenever a field of an exchange changes. */
  onChange: (updated: KnowledgeExchange[]) => void;
  /** Rewrites the exchanges through an updater run against the list as it stands; the list tools write this way. */
  onEdit: (update: (current: KnowledgeExchange[]) => KnowledgeExchange[]) => void;
  /** The kinds of knowledge available to spend, for the picker. */
  tags: KnowledgeTag[];
};

/**
 * Builds a blank exchange, ready to be named.
 * @returns {KnowledgeExchange} An empty exchange row.
 */
const buildEmptyExchange = (): KnowledgeExchange =>
{
  return {
    key: '',
    tagKey: '',
    cost: 100,
    output: {
      id: 0,
      type: 'i',
      count: 1,
    },
  };
};

/**
 * The standing offers to convert knowledge into something real.
 *
 * An exchange is named rather than found by the kind of knowledge it spends, because a kind may be
 * worth spending on more than one thing - and "trade all of it" stops meaning anything the moment a
 * second buyer exists. The event that performs a trade names the offer.
 *
 * Trading converts every whole unit the balance can afford at once. Whatever is left over is smaller
 * than the price of one and stays banked toward the next.
 * @param {KnowledgeExchangesTabProps} props The exchanges, the change handlers, and the available kinds.
 */
const KnowledgeExchangesTab = ({ exchanges, onChange, onEdit, tags }: KnowledgeExchangesTabProps) =>
{
  //region state
  const [ selectedIndex, setSelectedIndex ] = useState<number>(0);
  const listWrapperRef = useRef<HTMLDivElement | null>(null);
  const { notice, notify, close } = useBoardNotice();
  //endregion state

  // the selection is held as an index so that adding and removing rows keeps the cursor somewhere sensible.
  const selectedExchange = exchanges[ selectedIndex ] ?? null;

  // add, clone, delete, move, copy and paste exchanges. a clone is a deep copy, so editing its output never edits
  // the original's.
  const rowTools = useListRows<KnowledgeExchange, KnowledgeExchange>({
    listId: `${ConfigFilenames.Proficiency}#knowledgeExchanges`,
    listLabel: 'Knowledge exchanges',
    identity: EXCHANGE_IDENTITY,
    rows: exchanges,
    edit: onEdit,
    toRow: (exchange) => exchange,
    fromRow: (row) => row,
    blankRow: buildEmptyExchange,
    selectedIndex,
    onSelectIndex: setSelectedIndex,
    listWrapperRef,
    notify,
    addSeed: CLEAN_KEY_LISTS.exchanges.seed,
  });

  //region updates
  /**
   * Applies a partial change to the selected exchange.
   * @param {Partial<KnowledgeExchange>} patch The fields that changed.
   */
  const patchSelectedExchange = (patch: Partial<KnowledgeExchange>) =>
  {
    if (selectedExchange === null)
    {
      return;
    }

    const updated = [ ...exchanges ];
    updated[ selectedIndex ] = {
      ...selectedExchange,
      ...patch,
    };

    onChange(updated);
  };

  /**
   * Applies a partial change to the selected exchange's output.
   * @param {Partial<Proficiency.KnowledgeExchangeOutput>} patch The output fields that changed.
   */
  const patchSelectedOutput = (patch: Partial<Proficiency.KnowledgeExchangeOutput>) =>
  {
    if (selectedExchange === null)
    {
      return;
    }

    patchSelectedExchange({
      output: {
        ...selectedExchange.output,
        ...patch,
      },
    });
  };

  /**
   * Updates which kind of knowledge this trade spends.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleTagKeyOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedExchange({ tagKey: event.target.value });
  };

  /**
   * Updates what one of the output costs.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleCostOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    const parsed = parseInt(event.target.value, 10);

    patchSelectedExchange({ cost: Number.isNaN(parsed)
      ? 0
      : parsed });
  };

  /**
   * Updates which datastore the output comes from.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleOutputTypeOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    patchSelectedOutput({ type: event.target.value });
  };

  /**
   * Updates which entry of that datastore is handed over.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleOutputIdOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    const parsed = parseInt(event.target.value, 10);

    patchSelectedOutput({ id: Number.isNaN(parsed)
      ? 0
      : parsed });
  };

  /**
   * Updates how many are handed over per unit traded.
   * @param {ChangeEvent<HTMLInputElement>} event The field's change event.
   */
  const handleOutputCountOnChangeEvent = (event: ChangeEvent<HTMLInputElement>) =>
  {
    const parsed = parseInt(event.target.value, 10);

    patchSelectedOutput({ count: Number.isNaN(parsed)
      ? 0
      : parsed });
  };
  //endregion updates

  //region render
  /**
   * Resolves one row of the exchange list: its key, and what it costs in which kind of knowledge.
   * @param {number} index The row being drawn.
   * @returns {VirtualizedSidebarRow} The row.
   */
  const getRow = (index: number): VirtualizedSidebarRow =>
  {
    const exchange = exchanges[ index ];
    if (exchange === undefined)
    {
      return { type: 'spacer' };
    }

    const label = exchange.key.length > 0
      ? `${exchange.key}: ${exchange.cost} ${exchange.tagKey}`
      : '(unnamed)';

    return {
      type: 'item',
      label,
    };
  };
  //endregion render

  return <>
    <Grid container rowSpacing={2} columnSpacing={2} sx={{ height: '100%' }}>
      <Grid size={4}>
        <BoardSectionCard title={'Exchanges'} density={'compact'}>
          <Box sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
            <VirtualizedSidebarList
              itemCount={exchanges.length}
              itemSize={VIRTUALIZED_SIDEBAR_DEFAULT_ITEM_SIZE}
              listHeight={VIRTUALIZED_SIDEBAR_DEFAULT_LIST_HEIGHT}
              labelMinCh={VIRTUALIZED_SIDEBAR_DEFAULT_LABEL_MIN_CH}
              selectedIndex={selectedIndex}
              getRow={getRow}
              onSelectIndex={setSelectedIndex}
              listWrapperRef={listWrapperRef}
              fillContainer
              searchable
              searchLabel={'Search exchanges'}
              rowTools={rowTools}
            />
          </Box>
        </BoardSectionCard>
      </Grid>

      <Grid
        size={8}
        sx={{
          position: 'sticky',
          top: 0,
          alignSelf: 'flex-start',
        }}
      >
        {selectedExchange !== null
          ? (
            <BoardSectionCard title={'Exchange'}>
              <Grid container rowSpacing={2} columnSpacing={2} alignItems={'flex-start'}>
                <Grid size={6}>
                  <KeyTextField
                    value={selectedExchange.key}
                    onChange={(key) => patchSelectedExchange({ key })}
                    normalize={CLEAN_KEY_LISTS.exchanges.normalize}
                    takenKeys={RowIdentities.otherKeys(EXCHANGE_IDENTITY, exchanges, selectedIndex)}
                    helperText={'What an event names to perform this trade.'}
                  />
                </Grid>

                <Grid size={6}>
                  <TextField
                    select
                    required
                    variant={'outlined'}
                    label={'Spends'}
                    value={selectedExchange.tagKey}
                    onChange={handleTagKeyOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Which kind of knowledge this trade takes.'}
                  >
                    {tags.map((tag) => (
                      <MenuItem key={tag.key} value={tag.key}>
                        {tag.name.length > 0
                          ? `${tag.name} (${tag.key})`
                          : tag.key}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                <Grid size={4}>
                  <TextField
                    type={'number'}
                    variant={'outlined'}
                    label={'Price'}
                    value={selectedExchange.cost}
                    onChange={handleCostOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Knowledge per one of the below.'}
                  />
                </Grid>

                <Grid size={4}>
                  <TextField
                    select
                    variant={'outlined'}
                    label={'Hands Over'}
                    value={selectedExchange.output.type}
                    onChange={handleOutputTypeOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Where the reward comes from.'}
                  >
                    {OUTPUT_TYPES.map((outputType) => (
                      <MenuItem key={outputType.value} value={outputType.value}>
                        {outputType.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                <Grid size={4}>
                  <TextField
                    type={'number'}
                    variant={'outlined'}
                    label={'Id'}
                    value={selectedExchange.output.id}
                    onChange={handleOutputIdOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Which entry is handed over.'}
                  />
                </Grid>

                <Grid size={4}>
                  <TextField
                    type={'number'}
                    variant={'outlined'}
                    label={'How Many'}
                    value={selectedExchange.output.count}
                    onChange={handleOutputCountOnChangeEvent}
                    size={'small'}
                    fullWidth
                    helperText={'Handed over per price paid.'}
                  />
                </Grid>
              </Grid>
            </BoardSectionCard>
          )
          : (
            <BoardEmptyState
              icon={<SwapHoriz sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}/>}
              message={'Select an exchange from the list, or add one with the button under it.'}
            />
          )}
      </Grid>
    </Grid>

    <BoardNotice notice={notice} onClose={close}/>
  </>;
};

export { KnowledgeExchangesTab };
