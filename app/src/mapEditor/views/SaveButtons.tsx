import React from 'react';
import { IconButton, Tooltip } from '@mui/material';
import { Logout, Save } from '@mui/icons-material';

/**
 * What the save buttons take: the window's save state, and what each button does.
 */
type SaveButtonsProps = {
  /**
   * Whether the window holds edits its files do not, and whether a save is under way.
   */
  readonly dirty: boolean;
  readonly saving: boolean;

  /**
   * The key that saves as well, named in Save's tooltip; left out in a window where no key saves.
   */
  readonly shortcut?: string;

  /**
   * How big the buttons are drawn, to match the buttons beside them; medium unless said.
   */
  readonly size?: 'small' | 'medium';

  readonly onSave: () => void;

  /**
   * Saves the window, then closes it once the save has landed (see saveThenClose); left out where the view does not fill
   * a window of its own, which then offers no Save and close.
   */
  readonly onSaveAndClose?: () => void;
};

/**
 * Keeps the focus where it is as a button is pressed, so a field still being typed in keeps it until the click, which
 * hands over what was typed itself. A button taking the focus would make the field hand its value over as it lost the
 * focus, before anything knows the press is a Save and close (see saveThenClose).
 * @param {React.MouseEvent} event The press.
 */
const keepFocus = (event: React.MouseEvent) =>
{
  event.preventDefault();
};

/**
 * A window's save buttons, drawn as icons like the undo and redo beside them. Save, a floppy disk, writes the window's
 * edits and keeps it open. Save and close, the disk and a way out, writes them and closes the window once they are
 * written, staying open to say why when they are not, and simply closes a window with nothing unsaved. Hovering either
 * says what it would do.
 * @param {SaveButtonsProps} props The window's save state, and what each button does.
 * @returns {React.JSX.Element} The buttons.
 */
const SaveButtons = (props: SaveButtonsProps) =>
{
  const { dirty, saving, shortcut, size = 'medium', onSave, onSaveAndClose } = props;
  const saveTitle = shortcut === undefined ? 'Save' : `Save (${shortcut})`;

  return (
    <>
      <Tooltip title={dirty ? saveTitle : 'Nothing to save'}>
        <span>
          <IconButton aria-label={'Save'} color={'primary'} size={size} disabled={dirty === false || saving} onClick={onSave}>
            <Save fontSize={size}/>
          </IconButton>
        </span>
      </Tooltip>
      {onSaveAndClose !== undefined && (
        <Tooltip title={dirty ? 'Save and close' : 'Close'}>
          <span>
            <IconButton
              aria-label={'Save and close'}
              color={'primary'}
              size={size}
              disabled={saving}
              onMouseDown={keepFocus}
              onClick={onSaveAndClose}
              sx={{ borderRadius: 2 }}
            >
              <Save fontSize={size}/>
              <Logout fontSize={size}/>
            </IconButton>
          </span>
        </Tooltip>
      )}
    </>
  );
};

export { SaveButtons };
export type { SaveButtonsProps };
