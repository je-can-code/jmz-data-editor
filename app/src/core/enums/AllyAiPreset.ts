/**
 * How much risk an ally takes: a reckless one always throws its strongest skill, a careful one sticks to what has
 * worked before.
 */
type AllyAiRisk = 'reckless' | 'balanced' | 'careful';

/**
 * How much an ally weighs healing, cleansing and buffing against attacking.
 */
type AllyAiSupport = 'offense' | 'balanced' | 'support';

/**
 * How close an ally fights to its target.
 */
type AllyAiSpacing = 'frontline' | 'midline' | 'backline';

/**
 * One ally AI preset: the value the note carries, what an author reads, its three axes, and one plain line on how it
 * fights.
 */
type AllyAiPresetOption = {
  readonly value: string;
  readonly label: string;
  readonly risk: AllyAiRisk;
  readonly support: AllyAiSupport;
  readonly spacing: AllyAiSpacing;
  readonly line: string;
};

/**
 * The preset an ally fights with when neither its actor nor its class names one.
 */
const DEFAULT_ALLY_AI_PRESET = 'generalist';

/**
 * The ten presets J-ABS-AllyAI knows, in its own documentation's order, frontline first. Each value is written into
 * the note exactly as the game spells it, hyphen included, since the game ignores any other spelling.
 */
const ALLY_AI_PRESET_OPTIONS: readonly AllyAiPresetOption[] = [
  {
    value: 'berserker',
    label: 'Berserker',
    risk: 'reckless',
    support: 'offense',
    spacing: 'frontline',
    line: 'Up close, always throwing its strongest skill.',
  },
  {
    value: 'guardian',
    label: 'Guardian',
    risk: 'careful',
    support: 'offense',
    spacing: 'frontline',
    line: 'Up close, attacking with what has worked before.',
  },
  {
    value: 'vanguard',
    label: 'Vanguard',
    risk: 'balanced',
    support: 'balanced',
    spacing: 'frontline',
    line: 'Up close, stepping in to help when someone is in danger.',
  },
  {
    value: 'war-priest',
    label: 'War Priest',
    risk: 'balanced',
    support: 'support',
    spacing: 'frontline',
    line: 'Up close, but heals, cleanses and buffs before it attacks.',
  },
  {
    value: 'skirmisher',
    label: 'Skirmisher',
    risk: 'balanced',
    support: 'offense',
    spacing: 'midline',
    line: 'Middle distance, all offense.',
  },
  {
    value: 'generalist',
    label: 'Generalist',
    risk: 'balanced',
    support: 'balanced',
    spacing: 'midline',
    line: 'Middle distance, stepping in to help when someone is in danger. The default.',
  },
  {
    value: 'cleric',
    label: 'Cleric',
    risk: 'careful',
    support: 'support',
    spacing: 'midline',
    line: 'Middle distance, healing, cleansing and buffing first.',
  },
  {
    value: 'artillery',
    label: 'Artillery',
    risk: 'careful',
    support: 'offense',
    spacing: 'backline',
    line: 'Far back, attacking with what has worked before.',
  },
  {
    value: 'wizard',
    label: 'Wizard',
    risk: 'balanced',
    support: 'offense',
    spacing: 'backline',
    line: 'Far back, all offense.',
  },
  {
    value: 'medic',
    label: 'Medic',
    risk: 'careful',
    support: 'support',
    spacing: 'backline',
    line: 'Far back, healing, cleansing and buffing first.',
  },
];

/**
 * One row of presets on the Actors board: every preset that fights at one spacing, under the name the row is headed
 * by.
 */
type AllyAiPresetGroup = {
  readonly spacing: AllyAiSpacing;
  readonly label: string;
  readonly presets: readonly AllyAiPresetOption[];
};

/**
 * The three spacings, frontline first, each with the name its row of presets is headed by.
 */
const ALLY_AI_SPACING_LABELS: readonly { readonly spacing: AllyAiSpacing; readonly label: string }[] = [
  { spacing: 'frontline', label: 'Frontline' },
  { spacing: 'midline', label: 'Midline' },
  { spacing: 'backline', label: 'Backline' },
];

/**
 * The presets grouped by how close they fight, frontline first, each group keeping the catalog's own order. The board
 * lays the presets out a row per spacing, so each card only has to name the other two axes.
 */
const ALLY_AI_PRESET_GROUPS: readonly AllyAiPresetGroup[] = ALLY_AI_SPACING_LABELS.map(({ spacing, label }) => ({
  spacing,
  label,
  presets: ALLY_AI_PRESET_OPTIONS.filter(option => option.spacing === spacing),
}));

/**
 * Names a preset the way an author reads it.
 * @param {string} value The preset as the note spells it.
 * @returns {string} The preset's name, or an empty string when the game knows no such preset.
 */
const allyAiPresetLabel = (value: string): string =>
{
  // find the preset by the exact spelling the game reads.
  const found = ALLY_AI_PRESET_OPTIONS.find(option => option.value === value);
  return found === undefined
    ? ''
    : found.label;
};

export { ALLY_AI_PRESET_GROUPS, ALLY_AI_PRESET_OPTIONS, DEFAULT_ALLY_AI_PRESET, allyAiPresetLabel };

export type { AllyAiPresetGroup, AllyAiPresetOption, AllyAiRisk, AllyAiSpacing, AllyAiSupport };
