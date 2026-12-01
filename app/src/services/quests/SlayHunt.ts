import SlayData = Questopedia.SlayData;

/**
 * Anything that knows whether enemies can roll it as a prefix or a suffix, the way a state does.
 */
type AffixAware = {
  passiveAbs: {
    enemyPrefix: boolean;
    enemySuffix: boolean;
  };
};

/**
 * Whether a slay objective hunts mutants rather than one enemy.
 *
 * This mirrors how the game decides it: an objective naming an enemy hunts that enemy alone and ignores every mutant
 * criterion beside it, while one naming none hunts mutants as soon as any criterion is set.
 * @param {SlayData} slay The objective's slay data.
 * @returns {boolean} True when the objective hunts mutants.
 */
const isMutantHunt = (slay: SlayData): boolean =>
{
  // an objective naming an enemy hunts that enemy and nothing else.
  if (slay.id > 0)
  {
    return false;
  }

  // without one, any criterion at all makes it a mutant hunt.
  return slay.mutant || slay.minTier > 0 || slay.stateIds.length > 0;
};

/**
 * Whether a slay objective could never count a single kill: it names no enemy, and says nothing about which mutants
 * count either. The game would let a player take it and never move it forward.
 * @param {SlayData} slay The objective's slay data.
 * @returns {boolean} True when nothing the player defeats could ever count.
 */
const huntsNothing = (slay: SlayData): boolean =>
{
  // an objective naming an enemy always has something to hunt.
  if (slay.id > 0)
  {
    return false;
  }

  // without one, it hunts nothing until some criterion says which mutants count.
  return isMutantHunt(slay) === false;
};

/**
 * Whether a mutant hunt still needs a name for its targets. The quest log builds the objective's line from that name,
 * so a hunt without one reads "Defeat 10 ." in game. A hunt for one enemy never needs one, since it goes by the
 * enemy's own name.
 * @param {SlayData} slay The objective's slay data.
 * @returns {boolean} True when a mutant hunt has no name, or only spaces, for its targets.
 */
const needsLabel = (slay: SlayData): boolean =>
{
  // only a mutant hunt is named by its label.
  if (isMutantHunt(slay) === false)
  {
    return false;
  }

  // spaces alone name nothing.
  return slay.label.trim() === '';
};

/**
 * Turns a slay objective into a hunt for one enemy, keeping the enemy and amount it already has.
 *
 * Every mutant criterion is cleared on the way, because the game treats an objective naming no enemy as a mutant hunt
 * whenever any criterion is left behind: a stripe tier still sitting on a hunt the board shows as "one enemy" would
 * keep counting mutants until an enemy was picked. The label goes too, since an enemy goes by its own name.
 * @param {SlayData} slay The objective's slay data.
 * @returns {SlayData} The same objective, hunting one enemy.
 */
const huntOneEnemy = (slay: SlayData): SlayData =>
{
  // keep the enemy and the amount, and clear everything that only a mutant hunt reads.
  return { ...slay, minTier: 0, mutant: false, stateIds: [], label: '' };
};

/**
 * Turns a slay objective into a mutant hunt, with the given changes on top.
 *
 * The enemy is cleared, because an objective naming one hunts that enemy alone. And it always counts mutants, so a
 * mutant hunt stays one however its narrowing changes: taking the stripe tier back to 0 with no state picked would
 * otherwise leave it hunting nothing at all.
 * @param {SlayData} slay The objective's slay data.
 * @param {Partial<SlayData>} changes Any other fields to change along the way.
 * @returns {SlayData} The same objective, hunting mutants.
 */
const huntMutants = (slay: SlayData, changes: Partial<SlayData> = {}): SlayData =>
{
  // apply the changes, then make sure it names no enemy and counts mutants.
  return { ...slay, ...changes, id: -1, mutant: true };
};

/**
 * The minimum stripe tier a mutant hunt writes for what was typed into its field. Tiers count up from 1, so anything
 * below 0, or anything that is not a number at all, means no tier is asked for.
 * @param {string} typed What was typed into the field.
 * @returns {number} The tier to write, 0 or higher.
 */
const minTierFrom = (typed: string): number =>
{
  // anything that is not a number asks for no tier.
  const tier = parseInt(typed) || 0;

  // and nothing asks for less than none.
  return Math.max(tier, 0);
};

/**
 * The states a mutant hunt can ask its targets to wear: every state enemies can roll as a prefix or a suffix.
 * @param {T[]} states Every state in the database.
 * @returns {T[]} Only the prefix and suffix states, in database order.
 */
const affixStates = <T extends AffixAware>(states: T[]): T[] =>
{
  // a state is an affix when enemies can roll it in either slot.
  return states.filter(state => state.passiveAbs.enemyPrefix || state.passiveAbs.enemySuffix);
};

/**
 * The state ids a mutant hunt writes for the states picked for it, in ascending order, so the file reads the same
 * however they were picked.
 * @param {{ id: number }[]} picked The states picked.
 * @returns {number[]} Their ids, ascending.
 */
const stateIdsOf = (picked: { id: number }[]): number[] =>
{
  // the file keeps them in id order, whatever order they were picked in.
  return picked
    .map(state => state.id)
    .toSorted((left, right) => left - right);
};

/**
 * The name a slay objective's targets go by: the enemy it names, or a mutant hunt's own label.
 * @param {SlayData} slay The objective's slay data.
 * @param {{ id: number, name: string }[]} enemies Every enemy in the database.
 * @returns {string} The targets' name, or an empty string when they have none.
 */
const slayTargetName = (slay: SlayData, enemies: { id: number; name: string }[]): string =>
{
  // an objective naming an enemy goes by that enemy's name.
  if (slay.id > 0)
  {
    return enemies.find(enemy => enemy.id === slay.id)?.name ?? '';
  }

  // without one, the hunt goes by its own label.
  return slay.label;
};

export {
  affixStates,
  huntMutants,
  huntOneEnemy,
  huntsNothing,
  isMutantHunt,
  minTierFrom,
  needsLabel,
  slayTargetName,
  stateIdsOf,
};
