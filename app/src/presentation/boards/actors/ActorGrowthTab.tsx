import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Autocomplete, Box, Button, Stack, TextField, Typography } from '@mui/material';
import { RPG_ClassDomainModel } from '@core/domain/entities/RPG_ClassDomainModel.ts';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { NaturalGrowthQuadrantsEditor } from '@presentation/components/naturalGrowth/NaturalGrowthQuadrantsEditor.tsx';
import { useLevelConfig } from '@presentation/context/resources/level.context.tsx';
import { NumberField } from '@mapEditor/views/commandEditors/editorFields.tsx';
import { ActorLevels } from '@services/actors/ActorLevels.ts';
import { BaseSlotsParser } from '@services/parsers/BaseSlotsParser.ts';
import { GrowthParser } from '@services/parsers/GrowthParser.ts';
import { type ActorTabProps } from '@boards/actors/actorTabProps.ts';

/**
 * The levels the skill slot preview shows the formula at, besides the actor's max level.
 */
const PREVIEW_LEVELS = [ 1, 50, 100 ];

/**
 * One class as the class box offers it.
 */
type ClassOption = {
  readonly id: number;
  readonly label: string;
};

/**
 * What the Growth tab takes beyond every tab's props.
 */
type ActorGrowthTabProps = ActorTabProps & {
  /**
   * Every class, for the class box.
   */
  readonly classes: readonly RPG_ClassDomainModel[];

  /**
   * The max level the game holds the actor to, or null while the level settings load.
   */
  readonly maxLevel: number | null;

  /**
   * The board's row revision, bumped whenever the actor's row is replaced wholesale under the same id, so every field
   * holding what was typed starts over from the new row.
   */
  readonly revision: number;
};

/**
 * The levels the skill slot preview shows: 1, 50 and 100, then the max level, leaving out any past the max level.
 * @param {number | null} maxLevel The max level the game uses, or null while it loads.
 * @returns {number[]} The levels, lowest first.
 */
const previewLevels = (maxLevel: number | null): number[] =>
{
  // until the max level is known, show the fixed levels alone.
  if (maxLevel === null)
  {
    return PREVIEW_LEVELS;
  }

  // a level past the max level never happens in game, so the preview leaves it out.
  const reachable = PREVIEW_LEVELS.filter(level => level < maxLevel);
  return [ ...reachable, maxLevel ];
};

/**
 * The skill slot formula's field: what was typed stays on screen, and only a formula the game can read is written
 * into the note, so a half-typed one never lands there. Emptying it takes the tag out. Under it, the slots the
 * formula gives at a few levels, and the class's own formula when it has one, since the game adds the two together.
 * @param {{ note: string, writeNote: (note: string) => void, classFormula: string, maxLevel: number | null }} props
 * The actor's note, how to write it back, the class's formula and the actor's max level.
 * @returns {React.JSX.Element} The field.
 */
const BaseSlotsField = (props: {
  note: string;
  writeNote: (note: string) => void;
  classFormula: string;
  maxLevel: number | null;
}) =>
{
  const { note, writeNote, classFormula, maxLevel } = props;
  const [ draft, setDraft ] = useState(() => BaseSlotsParser.read(note));
  const formula = draft.trim();
  const readable = formula === '' || BaseSlotsParser.isValidFormula(formula);

  /**
   * Keeps what was typed, and writes it into the note once it is a formula the game can read.
   * @param {string} typed The field's text.
   */
  const handleChange = (typed: string) =>
  {
    setDraft(typed);
    const next = typed.trim();
    if (next === '' || BaseSlotsParser.isValidFormula(next))
    {
      writeNote(BaseSlotsParser.write(note, next));
    }
  };

  // show what the formula gives at each level, once there is a formula the game can read.
  const preview = formula !== '' && readable
    ? previewLevels(maxLevel)
      .map(level => `Lv ${level}: ${GrowthParser.evaluateFormula(formula, level)}`)
      .join(' · ')
    : '';

  let helperText = 'Empty uses the game\'s default number of slots.';
  if (!readable)
  {
    helperText = 'The game can\'t read this, so it isn\'t saved. Use numbers, a.level, Math and + - * / ( ).';
  }
  else if (preview !== '')
  {
    helperText = preview;
  }

  return (
    <Stack spacing={1}>
      <TextField
        label={'Skill slots'}
        value={draft}
        onChange={event => handleChange(event.target.value)}
        error={!readable}
        helperText={helperText}
        size={'small'}
        fullWidth
        sx={{ '& .MuiInputBase-input': { fontFamily: 'monospace' } }}
      />
      {classFormula === ''
        ? null
        : <Typography variant={'caption'} color={'text.secondary'}>{`Your class adds its own: ${classFormula}`}</Typography>}
    </Stack>
  );
};

/**
 * The actor's class, the levels it starts at and stops at, its skill slots and its natural growth. The max levels
 * are set for every actor on the Level board, so they show here greyed out, with a way over to change them.
 * @param {ActorGrowthTabProps} props The actor, its class, every class, its max level and how to change it.
 * @returns {React.JSX.Element} The tab.
 */
const ActorGrowthTab = (props: ActorGrowthTabProps) =>
{
  const { actor, actorClass, patch, writeNote, classes, maxLevel, revision } = props;
  const { levelConfig } = useLevelConfig();
  const navigate = useNavigate();
  const location = useLocation();

  // offer every class by id and name, the way the other tables list their rows.
  const classOptions = useMemo((): ClassOption[] => classes
    .map(rpgClass => ({ id: rpgClass.id, label: `${rpgClass.id}: ${rpgClass.name}` })), [ classes ]);

  // a class id that names no class still shows, so it can be seen and replaced.
  const classValue = classOptions.find(option => option.id === actor.classId)
    ?? { id: actor.classId, label: `${actor.classId}: (no such class)` };

  const defaultMaxText = levelConfig === null
    ? '–'
    : String(levelConfig.defaultBeyondMaxLevel);
  const trueMaxText = levelConfig === null
    ? '–'
    : String(levelConfig.trueMaxLevel);
  const classFormula = actorClass === null
    ? ''
    : BaseSlotsParser.read(actorClass.note);

  return (
    <Stack spacing={2}>
      <BoardSectionCard title={'Class'}>
        <Autocomplete<ClassOption, false, true, false>
          size={'small'}
          options={classOptions}
          value={classValue}
          disableClearable
          getOptionLabel={option => option.label}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_event, picked) => patch({ classId: picked.id })}
          renderInput={params => <TextField {...params} label={'Class'}/>}
          sx={{ maxWidth: 420 }}
        />
      </BoardSectionCard>

      <BoardSectionCard title={'Levels'}>
        <Stack spacing={2}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
            {maxLevel === null
              ? <TextField size={'small'} label={'Starting level'} value={actor.initialLevel} disabled sx={{ width: 140 }}/>
              : (
                <NumberField
                  label={'Starting level'}
                  value={actor.initialLevel}
                  min={1}
                  max={maxLevel}
                  width={140}
                  onChange={(initialLevel) => patch({ initialLevel })}
                />
              )}
            <TextField
              size={'small'}
              label={'Default max level'}
              value={defaultMaxText}
              helperText={'Every actor\'s max level, set on the Level board.'}
              disabled
              sx={{ width: 220 }}
            />
            <TextField
              size={'small'}
              label={'True max level'}
              value={trueMaxText}
              helperText={'Anything that raises a max level can lift it this far.'}
              disabled
              sx={{ width: 220 }}
            />
          </Box>
          {ActorLevels.usesOwnMaxLevel(actor.maxLevel)
            ? (
              <Alert severity={'info'}>
                {`Below 99, the game stops this actor at ${actor.maxLevel} instead of the default.`}
              </Alert>
            )
            : null}
          <Box>
            <Button variant={'outlined'} size={'small'} onClick={() => navigate(`/level${location.search}`)}>
              Change these on the Level board
            </Button>
          </Box>
        </Stack>
      </BoardSectionCard>

      <BoardSectionCard title={'Skill slots'}>
        <BaseSlotsField
          key={`${actor.id}:${revision}`}
          note={actor.note}
          writeNote={writeNote}
          classFormula={classFormula}
          maxLevel={maxLevel}
        />
      </BoardSectionCard>

      <NaturalGrowthQuadrantsEditor
        note={actor.note}
        onNoteChange={writeNote}
        subjectId={actor.id}
        revision={revision}
      />
    </Stack>
  );
};

export { ActorGrowthTab };
