/**
 * Decides whether a map's music or ambience plays on arriving once a track has been picked for it.
 *
 * MZ only ever plays a map's own track when "play on arriving" is on: with it off, the track is never heard, and
 * whatever was already playing carries on into the map. So picking a track turns it on, because a track chosen to
 * never play is never what an author means. Picking no track leaves it as it was, because "play on arriving" with no
 * track is how a map silences what was playing before it.
 * @param {string} track The track picked, without its extension; empty for none.
 * @param {boolean} playsOnArriving Whether the map plays its track on arriving now.
 * @returns {boolean} Whether it plays on arriving after the pick.
 */
const playsOnArrivingAfterPick = (track: string, playsOnArriving: boolean): boolean =>
{
  // a track was picked to be heard.
  if (track !== '')
  {
    return true;
  }

  // no track keeps whatever the map did before.
  return playsOnArriving;
};

export { playsOnArrivingAfterPick };
