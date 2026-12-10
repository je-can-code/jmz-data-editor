import { commitTyping } from './commitTyping.ts';
import type { WindowTelling } from './windowTelling.ts';

/**
 * What Save and close needs from the window it closes.
 */
type ClosingWindow = {
  /**
   * What the window has told the author, counted as each thing is told, in a notice, beneath a field or above its lists,
   * and which of its boxes still hold a value it refused. Whatever it tells while what is being typed is handed over can
   * only be why that was refused.
   */
  readonly telling: WindowTelling;

  /**
   * Saves the window, settling on whether the save landed: written, or nothing there to write. A save held back or one
   * that failed has told the author why by the time it settles, and settles on false; it never rejects.
   */
  readonly save: () => Promise<boolean>;

  /**
   * Closes the window.
   */
  readonly close: () => void;
};

/**
 * Saves a window, then closes it, but only when closing loses nothing. Whatever the author is typing is handed over
 * first, as a save hands it over, and a value the window refuses keeps it open: a refused value lives only in its field,
 * or is gone with a notice saying why, and closing would take either away unread. A value refused earlier and still
 * standing in its box keeps the window open too, the author put back in the box. A save held back or one that failed
 * keeps the window open as well, saying why. A window with nothing unsaved writes nothing, and simply closes.
 *
 * The button must leave the focus where it was when pressed (see SaveButtons). The typing is then handed over here,
 * inside the press, where a refusal is seen before anything is saved, rather than as the field loses its focus to the
 * button, before anything knows the press is a Save and close.
 * @param {ClosingWindow} closing The window.
 * @returns {Promise<void>} Settles once the window is closed, or kept open.
 */
const saveThenClose = (closing: ClosingWindow): Promise<void> =>
{
  const { telling } = closing;

  // anything told while what was being typed is handed over is why it was refused, and keeps the window open to say so.
  const before = telling.told();
  commitTyping();
  if (telling.told() !== before)
  {
    return Promise.resolve();
  }

  // a value refused before the press, left standing in its box as the author moved on, would close with the window, so
  // the window stays and puts the author back in the box, where why it was refused still shows.
  const [ standing ] = telling.standing();
  if (standing !== undefined)
  {
    standing.show();
    return Promise.resolve();
  }

  // the window closes only once the save has landed; one held back or failed has said why, and the window stays.
  return closing.save().then(landed =>
  {
    if (landed)
    {
      closing.close();
    }
  });
};

export { saveThenClose };
export type { ClosingWindow };
