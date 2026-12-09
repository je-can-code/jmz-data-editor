import React, { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';

/**
 * A value a box refused, still standing in it with why beneath it. What was typed lives nowhere but the box, so closing
 * the window would take it away unread.
 */
type StandingRefusal = {
  /**
   * Puts the author back in the box, bringing it into view.
   */
  readonly show: () => void;
};

/**
 * What a window keeps of its word with the author, for Save and close to read (see saveThenClose): how many times it has
 * told them something, wherever in the window that was told, and which of its boxes still hold a value it refused.
 */
type WindowTelling = {
  /**
   * Counts one more thing told to the author.
   */
  readonly tell: () => void;

  /**
   * How many things the window has told the author so far.
   */
  readonly told: () => number;

  /**
   * Marks a box as holding a refused value until the release handed back is called; show puts the author back in it.
   */
  readonly stand: (show: () => void) => () => void;

  /**
   * The refused values standing in the window's boxes, the one that has stood longest first; none when nothing stands.
   */
  readonly standing: () => readonly StandingRefusal[];
};

/**
 * Makes a window's telling, with nothing told and nothing standing.
 * @returns {WindowTelling} The telling.
 */
const createWindowTelling = (): WindowTelling =>
{
  let count = 0;
  const standing = new Set<StandingRefusal>();
  return {
    tell: () =>
    {
      count += 1;
    },
    told: () => count,
    stand: show =>
    {
      // each refusal stands as an entry of its own, so its release takes that entry away and no other.
      const refusal: StandingRefusal = { show };
      standing.add(refusal);
      return () =>
      {
        standing.delete(refusal);
      };
    },
    standing: () => [ ...standing ],
  };
};

/**
 * Where anything outside a window that closes itself tells the author, such as the workspace: nothing there closes over
 * what was told, so none of it is kept.
 */
const UNHEARD: WindowTelling = {
  tell: () => undefined,
  told: () => 0,
  stand: () => () => undefined,
  standing: () => [],
};

/**
 * The telling of the window a component sits in, handed down by the window (see useWindowTelling).
 */
const WindowTellingContext = createContext<WindowTelling>(UNHEARD);

/**
 * Gives a window its telling, the same one for as long as the window lasts, for it to hand down through
 * WindowTellingContext and count its own messages in.
 * @returns {WindowTelling} The telling.
 */
const useWindowTelling = (): WindowTelling =>
{
  const [ telling ] = useState(createWindowTelling);
  return telling;
};

/**
 * A message for the author, such as why an edit was refused: state like any other, except that each message set counts
 * as told by the window it is shown in, so a Save and close that brought it about stays open to show it.
 * @returns {[ string | null, (message: string | null) => void ]} The message shown, or null for none, and what sets it.
 */
const useToldMessage = (): [ string | null, (message: string | null) => void ] =>
{
  const telling = useContext(WindowTellingContext);
  const [ message, setShownMessage ] = useState<string | null>(null);

  /**
   * Shows a message, counting it as told, or clears the one shown.
   * @param {string | null} next The message, or null to clear it.
   */
  const setMessage = useCallback((next: string | null) =>
  {
    if (next !== null)
    {
      telling.tell();
    }

    setShownMessage(next);
  }, [ telling ]);

  return [ message, setMessage ];
};

/**
 * Why a box refused the value typed in it, which the box keeps until it is taken or put back: told by the window like any
 * message, and standing in it for as long as it is shown, so a Save and close pressed after the author moved on puts
 * them back in the box rather than closing over what was typed there. The standing follows the setter at once rather than
 * a render later, so a value handed over and taken by the very press of Save and close no longer stands when it looks.
 * @param {React.RefObject<HTMLElement | null>} box The box.
 * @returns {[ string | null, (refusal: string | null) => void ]} Why the box's value was refused, or null when nothing
 * stands refused, and what sets it.
 */
const useBoxRefusal = (box: React.RefObject<HTMLElement | null>): [ string | null, (refusal: string | null) => void ] =>
{
  const telling = useContext(WindowTellingContext);
  const [ refusal, setShownRefusal ] = useState<string | null>(null);
  const release = useRef<() => void>(() => undefined);

  /**
   * Shows why the box's value was refused, telling it and standing it, or clears the one shown.
   * @param {string | null} next Why, or null to clear it.
   */
  const setRefusal = useCallback((next: string | null) =>
  {
    // whatever stood gives way to the next refusal, or to none.
    release.current();
    release.current = () => undefined;
    if (next !== null)
    {
      telling.tell();
      release.current = telling.stand(() => box.current?.focus());
    }

    setShownRefusal(next);
  }, [ telling, box ]);

  // a box leaving the window takes its refusal with it, in the same moment it goes.
  useLayoutEffect(() => () =>
  {
    release.current();
  }, []);

  return [ refusal, setRefusal ];
};

export { createWindowTelling, useBoxRefusal, useToldMessage, useWindowTelling, WindowTellingContext };
export type { StandingRefusal, WindowTelling };
