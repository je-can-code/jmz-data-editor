import { InputAdornment, TextField } from '@mui/material';
import { Key } from '@mui/icons-material';
import React from 'react';
import type { RowKey } from '@services/rows/RowKeys.ts';

type KeyTextFieldProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;

  /**
   * The keys the list's other entries use. A key typed here that repeats one of them is flagged, and still written,
   * since an author renaming two entries in turn passes through a moment where both share a key. Leave out the
   * entry's own key, or it would always be flagged.
   */
  takenKeys?: ReadonlySet<RowKey>;

  /**
   * Cleans what is typed before it is handed on, for a list whose keys only allow some characters.
   */
  normalize?: (typed: string) => string;

  /**
   * A line under the field, such as which characters a key may hold; the repeated-key warning takes its place while
   * it shows.
   */
  helperText?: string;

  /**
   * A problem with the key that the other entries' keys cannot reveal, such as a word the game reads as something
   * else. Like a repeated key, it is flagged and still written; it takes the helper line's place, and an empty string
   * flags nothing. The repeated-key warning shows ahead of it.
   */
  warning?: string;
};

/**
 * What the field says under a key another entry already uses.
 */
const REPEATED_KEY_WARNING = 'Another entry already uses this key.';

/**
 * Picks the line under the field: a repeated key's warning first, then any other warning the list hands over, then
 * the helper line.
 * @param {boolean} repeated Whether another entry already uses the key.
 * @param {string} warning The list's other warning; an empty string for none.
 * @param {string | undefined} helperText The helper line, if the list gives one.
 * @returns {string | undefined} The line to show, if any.
 */
const lineUnder = (repeated: boolean, warning: string, helperText: string | undefined): string | undefined =>
{
  // a repeated key is the warning every keyed list shares, so it speaks first.
  if (repeated)
  {
    return REPEATED_KEY_WARNING;
  }

  return warning === ''
    ? helperText
    : warning;
};

export default function KeyTextField({
  value,
  onChange,
  disabled,
  takenKeys,
  normalize,
  helperText,
  warning = '',
}: KeyTextFieldProps)
{
  // a key another entry already uses is worth a warning, never a refusal; an empty key names nothing to repeat.
  const repeated = takenKeys !== undefined && value !== '' && takenKeys.has(value);

  // any other warning the list hands over is flagged in the same colour.
  const flagged = repeated || warning !== '';

  return <>
    <TextField
      required
      disabled={disabled ?? false}
      variant={'outlined'}
      label={'Key'}
      value={value}
      onChange={(event) => onChange(normalize === undefined
        ? event.target.value
        : normalize(event.target.value))}
      helperText={lineUnder(repeated, warning, helperText)}
      size={'small'}
      fullWidth
      slotProps={{
        input: {
          startAdornment: <InputAdornment position={'start'}>
            <Key/>
          </InputAdornment>
        },
        formHelperText: {
          sx: flagged ? { color: 'warning.main' } : {},
        },
      }}
      sx={{
        '& .MuiOutlinedInput-root': {
          fontFamily: 'monospace',
        },
      }}
    />
  </>;
}
