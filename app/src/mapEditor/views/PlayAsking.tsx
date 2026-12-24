import React, { useRef, useState, useSyncExternalStore } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText } from '@mui/material';
import type { WindowShell } from '../../core/infrastructure/shell/WindowShell.ts';
import type { DocumentHub } from '../core/history/DocumentHub.ts';

/**
 * One Play, ready to go: it settles once the shell has said what became of the game, and never rejects.
 */
type Play = () => Promise<void>;

/**
 * What asking before a Play hands whatever offers one: the way to ask for a Play, whether one is on its way, and the
 * question to draw once.
 */
type PlayAsking = {
  /**
   * Plays at once when nothing is unsaved, and asks first otherwise, playing only once the answer is Play.
   */
  readonly choose: (play: Play) => void;

  /**
   * Whether a Play is on its way, so whatever offers one can rest until the shell has answered.
   */
  readonly playing: boolean;

  /**
   * The question, open only while it is being asked.
   */
  readonly question: React.JSX.Element;
};

/**
 * The Play nothing has asked for yet, which only stands in until one is chosen.
 */
const NO_PLAY: Play = () => Promise.resolve();

/**
 * Follows whether the NW.js shell has answered this page, which it may well do only after the page first draws. Only
 * the shell can start a game, so nothing offers a Play until it has.
 * @param {WindowShell} shell The page's window shell.
 * @returns {boolean} True once it has.
 */
const useShellRelayed = (shell: WindowShell): boolean =>
{
  return useSyncExternalStore(shell.subscribe, () => shell.isRelayed);
};

/**
 * Asks before a Play while edits here are not yet saved. The game plays what is on disk, so a Play with edits not yet
 * saved would play without them, and the person is asked whether that is what they want; with nothing unsaved it plays
 * at once. The bar's Play and the map's Play from a tile ask the same question the same way.
 * @param {DocumentHub} hub The window's documents, which know what is unsaved.
 * @returns {PlayAsking} The way to ask for a Play, whether one is on its way, and the question.
 */
const usePlayAsking = (hub: DocumentHub): PlayAsking =>
{
  const [ asking, setAsking ] = useState(false);
  const [ playing, setPlaying ] = useState(false);
  const chosen = useRef<Play>(NO_PLAY);

  /**
   * Plays what was chosen, resting until the shell has said what became of it.
   */
  const play = () =>
  {
    setAsking(false);
    setPlaying(true);
    chosen.current()
      .finally(() => setPlaying(false));
  };

  /**
   * Plays at once when nothing is unsaved, and asks first otherwise.
   * @param {Play} next The Play to make.
   */
  const choose = (next: Play) =>
  {
    chosen.current = next;
    if (hub.dirtyKeys().length > 0)
    {
      setAsking(true);
      return;
    }

    play();
  };

  const question = (
    <Dialog open={asking} onClose={() => setAsking(false)}>
      <DialogContent>
        <DialogContentText>
          Play without your unsaved changes?
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setAsking(false)}>
          Cancel
        </Button>
        {/* the question stays pressable while it fades out, so its Play rests too, or a double-click plays twice. */}
        <Button autoFocus disabled={playing} onClick={play}>
          Play
        </Button>
      </DialogActions>
    </Dialog>
  );

  return { choose, playing, question };
};

export {
  usePlayAsking,
  useShellRelayed,
};
export type {
  Play,
  PlayAsking,
};
