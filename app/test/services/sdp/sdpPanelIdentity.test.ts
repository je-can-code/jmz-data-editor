import { describe, expect, it } from 'vitest';
import { SDP_PANEL_IDENTITY } from '@services/sdp/sdpPanelIdentity.ts';
import { RowIdentities } from '@services/rows/RowIdentity.ts';

/**
 * An SDP panel whose key ends in "___" is a section header in the list, so the list tools must never mint a key that
 * loses that ending, or a cloned header would quietly become a panel. `SDP_PANEL_IDENTITY` owes the SDP board two
 * things on top of the shared key rule: a header's clone seed keeps the ending, and the number telling a repeat apart
 * goes before the ending. Ordinary panels follow the shared rule exactly.
 */
describe('SDP_PANEL_IDENTITY', () =>
{
  it('mints an ordinary panel\'s key by the shared rule', () =>
  {
    // Arrange
    const taken = new Set([ 'newPanel', 'newPanel2' ]);

    // Act
    const key = SDP_PANEL_IDENTITY.mintKey('newPanel', taken);

    // Assert
    expect(key)
      .toBe('newPanel3');
  });

  it('seeds a header\'s clone with the copy marker before the ending', () =>
  {
    // Arrange
    const key = 'metals___';

    // Act
    const seed = RowIdentities.cloneSeed(SDP_PANEL_IDENTITY, key);

    // Assert
    expect(seed)
      .toBe('metals_copy___');
  });

  it('seeds an ordinary panel\'s clone the shared way', () =>
  {
    // Arrange
    const key = 'iron';

    // Act
    const seed = RowIdentities.cloneSeed(SDP_PANEL_IDENTITY, key);

    // Assert
    expect(seed)
      .toBe('iron_copy');
  });

  it('keeps the ending when a header\'s key is taken, numbering before it', () =>
  {
    // Arrange- the header copy taken, beside an ordinary panel sharing its stem, which must not count.
    const taken = new Set([ 'metals___', 'metals_copy___', 'metals_copy2' ]);

    // Act
    const key = SDP_PANEL_IDENTITY.mintKey('metals_copy___', taken);

    // Assert
    expect(key)
      .toBe('metals_copy2___');
  });

  it('keeps a header\'s seed as it is when no header uses it', () =>
  {
    // Arrange- only an ordinary panel shares the stem.
    const taken = new Set([ 'metals_copy' ]);

    // Act
    const key = SDP_PANEL_IDENTITY.mintKey('metals_copy___', taken);

    // Assert
    expect(key)
      .toBe('metals_copy___');
  });
});
