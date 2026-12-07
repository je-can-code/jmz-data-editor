import { useCallback, useState } from 'react';
import { MuiSnackbarSeverity } from '@core/enums/MuiSnackbar.ts';

/**
 * The message a board is showing in its corner, and whether it is showing at all.
 */
type BoardNoticeState = {
  open: boolean;
  message: string;
  severity: MuiSnackbarSeverity;
};

/**
 * What {@link useBoardNotice} hands a board: the notice to draw, a way to show a new one, and a way to close it.
 */
type BoardNoticeHandle = {
  notice: BoardNoticeState;
  notify: (message: string, severity: MuiSnackbarSeverity) => void;
  close: () => void;
};

/**
 * Keeps the short message a board shows after an action, such as the list tools' "Added 1 row.", for boards that had
 * no messages of their own before the list tools came. Draw it with {@link BoardNotice}.
 * @returns {BoardNoticeHandle} The notice and its controls.
 */
const useBoardNotice = (): BoardNoticeHandle =>
{
  const [ notice, setNotice ] = useState<BoardNoticeState>({
    open: false,
    message: '',
    severity: MuiSnackbarSeverity.Success,
  });

  const notify = useCallback((message: string, severity: MuiSnackbarSeverity) =>
  {
    setNotice({ open: true, message, severity });
  }, []);

  const close = useCallback(() =>
  {
    setNotice((current) => ({ ...current, open: false }));
  }, []);

  return { notice, notify, close };
};

export { useBoardNotice };
export type { BoardNoticeHandle, BoardNoticeState };
