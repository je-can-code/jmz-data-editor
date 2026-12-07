import { Alert, Snackbar } from '@mui/material';
import type { BoardNoticeState } from '@presentation/hooks/useBoardNotice.ts';

/**
 * How long a notice stays before it closes by itself, in milliseconds; the same as every board's own messages.
 */
const NOTICE_DURATION_MS = 3000;

/**
 * Draws the short message a board keeps with {@link useBoardNotice}, in the corner, the way every board shows its
 * messages.
 * @param {{ notice: BoardNoticeState, onClose: () => void }} props The notice, and what closing it does.
 * @returns {React.JSX.Element} The notice.
 */
const BoardNotice = (props: { notice: BoardNoticeState; onClose: () => void }) =>
{
  const { notice, onClose } = props;
  return (
    <Snackbar open={notice.open} autoHideDuration={NOTICE_DURATION_MS} onClose={onClose}>
      <Alert severity={notice.severity} variant={'filled'} onClose={onClose}>
        {notice.message}
      </Alert>
    </Snackbar>
  );
};

export { BoardNotice };
