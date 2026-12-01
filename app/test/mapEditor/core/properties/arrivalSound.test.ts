import { describe, expect, it } from 'vitest';
import { playsOnArrivingAfterPick } from '../../../../src/mapEditor/core/properties/arrivalSound.ts';

/*
 * MZ only plays a map's own music or ambience when "play on arriving" is on, so a track picked with it off would never
 * be heard. Picking a track therefore turns it on. Picking no track leaves it alone either way: on with no track is
 * how a map falls silent on arriving, and off with no track lets the last map's music carry on, and both are choices.
 */
describe('arrivalSound', () =>
{
  describe('playsOnArrivingAfterPick', () =>
  {
    it('turns playing on arriving on once a track is picked', () =>
    {
      // Arrange.

      // Act.
      const plays = playsOnArrivingAfterPick('Theme1', false);

      // Assert.
      expect(plays)
        .toBe(true);
    });

    it('keeps a silent arrival silent when no track is picked', () =>
    {
      // Arrange: on with no track silences whatever was playing.

      // Act.
      const plays = playsOnArrivingAfterPick('', true);

      // Assert.
      expect(plays)
        .toBe(true);
    });

    it('leaves playing on arriving off when no track is picked', () =>
    {
      // Arrange.

      // Act.
      const plays = playsOnArrivingAfterPick('', false);

      // Assert.
      expect(plays)
        .toBe(false);
    });
  });
});
