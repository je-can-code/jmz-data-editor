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
};

/**
 * What the field says under a key another entry already uses.
 */
const REPEATED_KEY_WARNING = 'Another entry already uses this key.';

export default function KeyTextField({
  value,
  onChange,
  disabled,
  takenKeys,
  normalize,
  helperText,
}: KeyTextFieldProps)
{
  // a key another entry already uses is worth a warning, never a refusal; an empty key names nothing to repeat.
  const repeated = takenKeys !== undefined && value !== '' && takenKeys.has(value);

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
      helperText={repeated ? REPEATED_KEY_WARNING : helperText}
      size={'small'}
      fullWidth
      slotProps={{
        input: {
          startAdornment: <InputAdornment position={'start'}>
            <Key/>
          </InputAdornment>
        },
        formHelperText: {
          sx: repeated ? { color: 'warning.main' } : {},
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
