import { Alert, Box, Chip, FormControlLabel, Grid, Stack, Switch, Typography } from '@mui/material';
import { ALLY_AI_PRESET_GROUPS, type AllyAiPresetOption, DEFAULT_ALLY_AI_PRESET, allyAiPresetLabel } from '@core/enums/AllyAiPreset.ts';
import { BoardSectionCard } from '@presentation/components/board/BoardSectionCard.tsx';
import { FieldRow, NumberField } from '@mapEditor/views/commandEditors/editorFields.tsx';
import { DefaultAiParser } from '@services/parsers/DefaultAiParser.ts';
import { JabsDataParser } from '@services/parsers/JabsDataParser.ts';
import { NoSwitchParser } from '@services/parsers/NoSwitchParser.ts';
import { type ActorTabProps } from '@boards/actors/actorTabProps.ts';

/**
 * One ally AI preset as a card to click: its name, how much risk it takes and what it focuses on, and a line on how it
 * fights. How close it fights is the row the card sits in, so the card leaves that out.
 * @param {{ option: AllyAiPresetOption, selected: boolean, isDefault: boolean, onPick: () => void }} props The
 * preset, whether it is the one the actor fights with, whether that is only because nothing else was chosen, and what
 * a click does.
 * @returns {React.JSX.Element} The card.
 */
const PresetCard = (props: { option: AllyAiPresetOption; selected: boolean; isDefault: boolean; onPick: () => void }) =>
{
  const { option, selected, isDefault, onPick } = props;
  return (
    <Box
      component={'button'}
      type={'button'}
      aria-pressed={selected}
      onClick={onPick}
      sx={{
        width: '100%',
        height: '100%',
        p: 1.5,
        // a button centres what it holds, which drops a card with a short line below its neighbours; a column from the
        // top lines every card in a row up.
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        gap: 0.75,
        textAlign: 'left',
        cursor: 'pointer',
        color: 'text.primary',
        bgcolor: selected ? 'action.selected' : 'transparent',
        border: 2,
        borderRadius: 1,
        borderColor: selected ? 'primary.main' : 'divider',
        font: 'inherit',
      }}
    >
      <Typography variant={'subtitle1'} component={'div'}>
        {isDefault ? `${option.label} (default)` : option.label}
      </Typography>
      <Stack direction={'row'} spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip size={'small'} label={`Risk: ${option.risk}`}/>
        <Chip size={'small'} label={`Focus: ${option.support}`}/>
      </Stack>
      <Typography variant={'body2'} color={'text.secondary'}>{option.line}</Typography>
    </Box>
  );
};

/**
 * How the actor fights as an ally: its AI preset, laid out a row per spacing, how far it sees and chases enemies, and
 * whether the party can switch to it as the leader. Where the actor's class sets the same thing, the class wins in
 * game, and a line says so.
 * @param {ActorTabProps} props The actor, its class and how to change the actor.
 * @returns {React.JSX.Element} The tab.
 */
const ActorAllyTab = (props: ActorTabProps) =>
{
  const { actor, actorClass, writeNote } = props;
  const classNote = actorClass === null
    ? ''
    : actorClass.note;

  // with no preset of its own, the actor fights with the default, which its card says.
  const preset = DefaultAiParser.read(actor.note);
  const shownPreset = preset === ''
    ? DEFAULT_ALLY_AI_PRESET
    : preset;
  const classPreset = DefaultAiParser.read(classNote);

  // only sight and pursuit are edited here; the rest of the battler data passes through as it is.
  const battlerData = JabsDataParser.readBattlerData(actor.note);
  const classBattlerData = JabsDataParser.readBattlerData(classNote);
  const locked = NoSwitchParser.read(actor.note);

  return (
    <Stack spacing={2}>
      <BoardSectionCard title={'AI preset'}>
        <Stack spacing={2}>
          {classPreset === ''
            ? null
            : <Alert severity={'info'}>{`Your class sets ${allyAiPresetLabel(classPreset)}, which wins.`}</Alert>}
          {ALLY_AI_PRESET_GROUPS.map(group => (
            <Box key={group.spacing}>
              <Typography variant={'subtitle2'} color={'text.secondary'} sx={{ mb: 1 }}>{group.label}</Typography>
              <Grid container spacing={1.5}>
                {group.presets.map(option => (
                  <Grid key={option.value} size={{ xs: 12, sm: 6, lg: 3 }}>
                    <PresetCard
                      option={option}
                      selected={option.value === shownPreset}
                      isDefault={preset === '' && option.value === DEFAULT_ALLY_AI_PRESET}
                      onPick={() => writeNote(DefaultAiParser.write(actor.note, option.value))}
                    />
                  </Grid>
                ))}
              </Grid>
            </Box>
          ))}
        </Stack>
      </BoardSectionCard>

      <BoardSectionCard title={'Sight and pursuit'}>
        <Stack spacing={1.5}>
          <FieldRow>
            <NumberField
              label={'Sight'}
              value={battlerData.sight}
              min={0}
              helperText={'0 uses the default.'}
              onChange={(sight) => writeNote(JabsDataParser.writeBattlerData(actor.note, { ...battlerData, sight }))}
            />
            <NumberField
              label={'Pursuit'}
              value={battlerData.pursuit}
              min={0}
              helperText={'0 uses the default.'}
              onChange={(pursuit) => writeNote(JabsDataParser.writeBattlerData(actor.note, { ...battlerData, pursuit }))}
            />
          </FieldRow>
          {classBattlerData.sight > 0
            ? <Alert severity={'info'}>{`Your class sets sight to ${classBattlerData.sight}, which wins.`}</Alert>
            : null}
          {classBattlerData.pursuit > 0
            ? <Alert severity={'info'}>{`Your class sets pursuit to ${classBattlerData.pursuit}, which wins.`}</Alert>
            : null}
        </Stack>
      </BoardSectionCard>

      <BoardSectionCard title={'Party'}>
        <Stack spacing={0.5}>
          <FormControlLabel
            label={'Can lead the party'}
            control={(
              <Switch
                checked={!locked}
                onChange={(_event, canLead) => writeNote(NoSwitchParser.write(actor.note, !canLead))}
              />
            )}
          />
          {locked
            ? (
              <Typography variant={'caption'} color={'text.secondary'}>
                The party can&apos;t switch to this actor as its leader.
              </Typography>
            )
            : null}
        </Stack>
      </BoardSectionCard>
    </Stack>
  );
};

export { ActorAllyTab };
