import { type KeyedIdentity, keyedByKey } from '@services/rows/RowIdentity.ts';
import { type RowKey, RowKeys } from '@services/rows/RowKeys.ts';

type Panel = Sdp.StatDistributionPanel;

/**
 * The ending that makes an SDP panel a section header in the list rather than a panel of its own.
 */
const SDP_HEADER_SUFFIX = '___';

/**
 * Splits a header key into the part before its ending.
 * @param {string} key A key ending in the header suffix.
 * @returns {string} The key without it.
 */
const headerStem = (key: string): string =>
{
  return key.slice(0, -SDP_HEADER_SUFFIX.length);
};

/**
 * Mints a panel key nothing in the list uses, by the shared rule. A header's key keeps its ending, so the number that
 * tells it apart goes before the ending rather than after it: `metals_copy___`, then `metals_copy2___`. Otherwise
 * a second copy of a header would stop being a header.
 * @param {RowKey} seed The seed.
 * @param {ReadonlySet<RowKey>} taken Every key the list already uses.
 * @returns {string} The new key.
 */
const mintPanelKey = (seed: RowKey, taken: ReadonlySet<RowKey>): string =>
{
  const text = String(seed);
  if (!text.endsWith(SDP_HEADER_SUFFIX))
  {
    return RowKeys.unique(text, taken);
  }

  // headers only ever collide with other headers, so count against the stems of the headers already taken.
  const takenStems = new Set([ ...taken ]
    .map(key => String(key))
    .filter(key => key.endsWith(SDP_HEADER_SUFFIX))
    .map(headerStem));

  return `${RowKeys.unique(headerStem(text), takenStems)}${SDP_HEADER_SUFFIX}`;
};

/**
 * The seed a cloned panel's key is minted from: the shared `_copy`, kept before a header's ending, so a cloned header
 * is still a header.
 * @param {RowKey} key The key of the panel being cloned.
 * @returns {string} The seed.
 */
const panelCloneSeed = (key: RowKey): string =>
{
  const text = String(key);
  return text.endsWith(SDP_HEADER_SUFFIX)
    ? `${RowKeys.cloneSeed(headerStem(text))}${SDP_HEADER_SUFFIX}`
    : RowKeys.cloneSeed(text);
};

/**
 * How the list tools know an SDP panel: by its key, with section headers keeping their ending through every new key.
 */
const SDP_PANEL_IDENTITY: KeyedIdentity<Panel> = {
  ...keyedByKey<Panel>(),
  mintKey: mintPanelKey,
  cloneSeed: panelCloneSeed,
};

export { SDP_HEADER_SUFFIX, SDP_PANEL_IDENTITY };
