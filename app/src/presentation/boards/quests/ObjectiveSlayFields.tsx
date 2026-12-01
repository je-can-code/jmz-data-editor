import React, { useMemo } from 'react';
import {
  Alert,
  Autocomplete,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';

import { useEnemies } from '@presentation/context/resources/enemies.context.tsx';
import { useStates } from '@presentation/context/resources/states.context.tsx';
import {
  affixStates,
  huntMutants,
  huntOneEnemy,
  huntsNothing,
  isMutantHunt,
  minTierFrom,
  needsLabel,
  stateIdsOf,
} from '@services/quests/SlayHunt.ts';
import SlayData = Questopedia.SlayData;

type ObjectiveSlayFieldsProps = {
  slay: SlayData;
  updateSlayFunc: (updatedSlay: SlayData) => void;
};

/**
 * The toggle's value for a hunt that names one enemy.
 */
const HUNT_ONE_ENEMY = 'one-enemy';

/**
 * The toggle's value for a hunt that counts mutants.
 */
const HUNT_MUTANTS = 'mutants';

/**
 * The fields of a slay objective: the one enemy to defeat and how many, or, for a mutant hunt, how many mutants to
 * defeat and which of them count.
 * @param {ObjectiveSlayFieldsProps} props The objective's slay data, and how to change it.
 * @returns {React.JSX.Element} The fields.
 */
const ObjectiveSlayFields = (props: ObjectiveSlayFieldsProps) =>
{
  const {
    slay,
    updateSlayFunc,
  } = props;

  const { data: enemies } = useEnemies();
  const { states } = useStates();

  // only prefix and suffix states can be asked of a mutant.
  const affixes = useMemo(() => affixStates(states), [ states ]);

  // the states this hunt asks for, as the picker shows them.
  const pickedAffixes = affixes.filter(state => slay.stateIds.includes(state.id));

  // which kind of hunt this is, read the same way the game reads it.
  const huntKind = isMutantHunt(slay) ? HUNT_MUTANTS : HUNT_ONE_ENEMY;

  // a mutant hunt with no name for its targets would leave a gap in its quest log line.
  const labelHelperText = needsLabel(slay)
    ? 'Name them, or the quest log reads "Defeat 10 ." in game.'
    : 'Finishes "Defeat 10 ..." in the quest log, like "striped beasts".';

  /**
   * Switches the objective between the two kinds of hunt.
   * @param {string | null} nextKind The kind picked, or null when the kind it already is was clicked again.
   */
  const handleHuntKindChange = (nextKind: string | null) =>
  {
    // clicking the kind it already is leaves it alone.
    if (nextKind === null)
    {
      return;
    }

    // switch to whichever kind was picked.
    updateSlayFunc(nextKind === HUNT_MUTANTS ? huntMutants(slay) : huntOneEnemy(slay));
  };

  /**
   * Renders how many targets have to be defeated, which both kinds of hunt ask for.
   */
  const renderAmount = () => (
    <TextField
      type={'number'}
      label={'Amount'}
      variant={'outlined'}
      size={'small'}
      value={slay.amount}
      onChange={event => updateSlayFunc({
        ...slay,
        amount: parseInt(event.target.value) || 0,
      })}
      sx={{ width: 110, flexShrink: 0 }}
    />
  );

  /**
   * Renders the fields of a hunt for one enemy, and a warning while no enemy is picked.
   */
  const renderOneEnemy = () => (
    <Stack spacing={1}>
      <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'}>
        <Autocomplete
          fullWidth
          size={'small'}
          options={enemies}
          getOptionLabel={(option) => `[${option.id}] ${option.name}`}
          value={enemies.find(enemy => enemy.id === slay.id) ?? null}
          onChange={(_, newValue) => updateSlayFunc({
            ...slay,
            id: newValue?.id ?? -1,
          })}
          renderInput={(params) => (
            <TextField {...params} label={'Select Enemy'} variant={'outlined'}/>
          )}
        />
        {renderAmount()}
      </Stack>
      {huntsNothing(slay) && (
        <Alert severity={'warning'} variant={'outlined'}>
          Pick the enemy to defeat, or hunt mutants instead.
        </Alert>
      )}
    </Stack>
  );

  /**
   * Renders the fields of a mutant hunt: what the quest log calls its targets, how many, and which mutants count.
   */
  const renderMutants = () => (
    <Stack spacing={1.5}>
      <Typography variant={'caption'} color={'text.secondary'}>
        Striped, prefixed, suffixed and named enemies all count as mutants.
      </Typography>
      <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'}>
        <TextField
          fullWidth
          label={'Quest log name'}
          variant={'outlined'}
          size={'small'}
          value={slay.label}
          onChange={event => updateSlayFunc(huntMutants(slay, { label: event.target.value }))}
          error={needsLabel(slay)}
          helperText={labelHelperText}
        />
        {renderAmount()}
      </Stack>
      <Stack direction={'row'} spacing={1.5} alignItems={'flex-start'}>
        <TextField
          type={'number'}
          label={'Minimum stripe tier'}
          variant={'outlined'}
          size={'small'}
          value={slay.minTier}
          onChange={event => updateSlayFunc(huntMutants(slay, { minTier: minTierFrom(event.target.value) }))}
          helperText={'0 counts every mutant.'}
          slotProps={{ htmlInput: { min: 0 } }}
          sx={{ width: 220, flexShrink: 0 }}
        />
        <Autocomplete
          multiple
          fullWidth
          size={'small'}
          options={affixes}
          getOptionLabel={(option) => `[${option.id}] ${option.name}`}
          value={pickedAffixes}
          onChange={(_, picked) => updateSlayFunc(huntMutants(slay, { stateIds: stateIdsOf(picked) }))}
          renderInput={(params) => (
            <TextField
              {...params}
              label={'Must wear one of'}
              variant={'outlined'}
              helperText={'Leave empty to count mutants wearing anything.'}
            />
          )}
        />
      </Stack>
    </Stack>
  );

  return (
    <Stack spacing={1.5}>
      <ToggleButtonGroup
        exclusive
        size={'small'}
        value={huntKind}
        onChange={(_, nextKind: string | null) => handleHuntKindChange(nextKind)}
      >
        <ToggleButton value={HUNT_ONE_ENEMY}>One enemy</ToggleButton>
        <ToggleButton value={HUNT_MUTANTS}>Mutants</ToggleButton>
      </ToggleButtonGroup>
      {huntKind === HUNT_MUTANTS ? renderMutants() : renderOneEnemy()}
    </Stack>
  );
};

export default ObjectiveSlayFields;
