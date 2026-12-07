import { type SyntheticEvent, useMemo } from 'react';
import { Autocomplete, Stack, TextField } from '@mui/material';
import { useStates } from '@presentation/context/resources/states.context.tsx';
import { type IdLabelRow } from '@presentation/components/usableItem/UsableEffectsEditor.tsx';

/**
 * What the passive state pickers take.
 */
type PassiveStatesFieldsProps = {
  readonly passiveStateIds: readonly number[];
  readonly uniquePassiveStateIds: readonly number[];
  readonly onChange: (passiveStateIds: number[], uniquePassiveStateIds: number[]) => void;
};

/**
 * Turns state ids into the picker's rows, in the order given. An id with no state behind it still shows, as
 * "(unset)", so a passive pointing past the end of the table is seen rather than silently dropped.
 * @param {readonly number[]} ids The chosen state ids.
 * @param {ReadonlyMap<number, IdLabelRow>} rowsById Every state's row, by id.
 * @returns {IdLabelRow[]} The rows for the ids.
 */
const rowsForIds = (ids: readonly number[], rowsById: ReadonlyMap<number, IdLabelRow>): IdLabelRow[] =>
{
  return ids.map(id => rowsById.get(id) ?? { id, label: `${id}: (unset)` });
};

/**
 * The two passive state pickers, plain and unique, shared by every board whose rows can grant passives. It takes
 * the chosen ids and hands new ones back, and never touches a note: the Skills board keeps the ids as fields and
 * writes its tags on save, while the Actors board reads and writes them in the note straight away, and each board
 * owns that choice.
 * @param {PassiveStatesFieldsProps} props The chosen ids and what to do with new ones.
 * @returns {React.JSX.Element} The pickers.
 */
const PassiveStatesFields = (props: PassiveStatesFieldsProps) =>
{
  const { passiveStateIds, uniquePassiveStateIds, onChange } = props;
  const { states } = useStates();

  // offer every real state; row 0 is the table's empty first entry, never a state.
  const options = useMemo((): IdLabelRow[] => states
    .filter(state => state.id > 0)
    .map(state => ({ id: state.id, label: `${state.id}: ${state.name}` })), [ states ]);

  // look the chosen ids up by id, so each picker shows its states by name.
  const rowsById = useMemo(() => new Map(options.map(row => [ row.id, row ])), [ options ]);

  /**
   * Hands back the plain passives the picker now holds, beside the unique ones as they were.
   * @param {SyntheticEvent} _event The picker's change event, unused.
   * @param {IdLabelRow[]} rows The rows the picker now holds.
   */
  const handlePassiveChange = (_event: SyntheticEvent, rows: IdLabelRow[]) =>
  {
    onChange(rows.map(row => row.id), [ ...uniquePassiveStateIds ]);
  };

  /**
   * Hands back the unique passives the picker now holds, beside the plain ones as they were.
   * @param {SyntheticEvent} _event The picker's change event, unused.
   * @param {IdLabelRow[]} rows The rows the picker now holds.
   */
  const handleUniqueChange = (_event: SyntheticEvent, rows: IdLabelRow[]) =>
  {
    onChange([ ...passiveStateIds ], rows.map(row => row.id));
  };

  return (
    <Stack spacing={1.5}>
      <Autocomplete<IdLabelRow, true, false, false>
        multiple
        size={'small'}
        options={options}
        getOptionLabel={row => row.label}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        value={rowsForIds(passiveStateIds, rowsById)}
        onChange={handlePassiveChange}
        sx={{ width: '100%' }}
        renderInput={params => (
          <TextField
            {...params}
            variant={'outlined'}
            label={'Passive states'}
            placeholder={'Search states…'}
          />
        )}
      />
      <Autocomplete<IdLabelRow, true, false, false>
        multiple
        size={'small'}
        options={options}
        getOptionLabel={row => row.label}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        value={rowsForIds(uniquePassiveStateIds, rowsById)}
        onChange={handleUniqueChange}
        sx={{ width: '100%' }}
        renderInput={params => (
          <TextField
            {...params}
            variant={'outlined'}
            label={'Passive states (unique)'}
            placeholder={'Search states…'}
          />
        )}
      />
    </Stack>
  );
};

export { PassiveStatesFields };
