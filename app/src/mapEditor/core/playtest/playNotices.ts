import type { PlayResult } from '../../../core/infrastructure/shell/WindowShell.ts';

/**
 * One notice a Play leaves behind: its words, and whether it reads as news or as a refusal.
 */
type PlayNotice = {
  readonly text: string;
  readonly severity: 'info' | 'error';
};

/**
 * What the bar's Play says once the shell has answered: news when the game started or was running already, and a
 * refusal when it did not start, for whatever reason.
 */
const PLAY_NOTICES: Readonly<Record<PlayResult, PlayNotice>> = {
  'started': { text: 'Playing.', severity: 'info' },
  'already-running': { text: 'Already running.', severity: 'info' },
  'not-a-game': { text: 'This folder isn\'t a game.', severity: 'error' },
  'failed': { text: 'The game didn\'t start.', severity: 'error' },
  'unavailable': { text: 'Play isn\'t available right now.', severity: 'error' },
};

/**
 * What a Play from a tile says. A game already running is a refusal here rather than news: that game goes on where it
 * is, and a running game cannot be moved to the tile, so the only way to start there is to close it and ask again.
 * Every other answer reads as the bar's Play does.
 */
const PLAY_HERE_NOTICES: Readonly<Record<PlayResult, PlayNotice>> = {
  ...PLAY_NOTICES,
  'started': { text: 'Playing from here.', severity: 'info' },
  'already-running': { text: 'The game is already running, so it can\'t start here. Close it, then play from here again.', severity: 'error' },
};

export {
  PLAY_HERE_NOTICES,
  PLAY_NOTICES,
};
export type {
  PlayNotice,
};
