import { useEffect, useRef } from 'react';

/**
 * Runs a board's re-read of the row it shows whenever the list tools' row revision changes: after a paste or a clear
 * rewrote that row, or an add, clone, delete or move changed which row is where. A board that keeps a copy of its
 * shown row needs this, or its next field edit would write the copy, and so the old row, back over the new one.
 *
 * It never runs when the board first draws, since a board picks its first row by itself, and a link in the address
 * bar may be naming another row at that moment. Declare it after {@link useListRows}, so it runs after the tools have
 * selected the row an edit left behind, in the same commit.
 * @param {number} revision The list tools' `rowRevision`.
 * @param {() => void} reread Shows the selected row again, as the list now holds it.
 */
const useRowRevisionEffect = (revision: number, reread: () => void): void =>
{
  const lastRevisionRef = useRef(revision);

  // the newest re-read, so the effect below runs only when the revision changes and still calls today's version.
  const rereadRef = useRef(reread);
  rereadRef.current = reread;

  useEffect(() =>
  {
    // the first draw, or a render that changed something else, has nothing to re-read.
    if (lastRevisionRef.current === revision)
    {
      return;
    }

    lastRevisionRef.current = revision;
    rereadRef.current();
  }, [ revision ]);
};

export { useRowRevisionEffect };
