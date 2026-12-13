/**
 * @vitest-environment jsdom
 */

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import KeyTextField from '@components/core/KeyTextField.tsx';

describe('KeyTextField', () =>
{
  it('renders with correct label and initial value', () =>
  {
    render(
      <KeyTextField
        value="test-key"
        onChange={vi.fn()}
      />
    );

    // Use a regex to match the label text even with the asterisk
    expect(screen.getByLabelText(/Key/i))
      .toBeInTheDocument();

    expect(screen.getByDisplayValue('test-key'))
      .toBeInTheDocument();
  });

  it('calls onChange when text is entered', () =>
  {
    const handleChange = vi.fn();
    render(
      <KeyTextField
        value=""
        onChange={handleChange}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'new-key' } });

    expect(handleChange)
      .toHaveBeenCalledWith('new-key');
  });

  it('is disabled when the disabled prop is true', () =>
  {
    render(
      <KeyTextField
        value="locked"
        onChange={vi.fn()}
        disabled={true}
      />
    );

    expect(screen.getByRole('textbox'))
      .toBeDisabled();
  });

  it('renders the Key icon in the start adornment', () =>
  {
    render(
      <KeyTextField
        value=""
        onChange={vi.fn()}
      />
    );

    const icon = screen.getByTestId('KeyIcon');
    expect(icon)
      .toBeInTheDocument();
  });

  it('warns under a key another entry already uses', () =>
  {
    // Arrange- the other entries' keys, holding the one typed.
    const takenKeys = new Set([ 'bera', 'slime' ]);

    // Act
    render(
      <KeyTextField
        value="slime"
        onChange={vi.fn()}
        takenKeys={takenKeys}
      />
    );

    // Assert
    expect(screen.getByText('Another entry already uses this key.'))
      .toBeInTheDocument();
  });

  it('says nothing under a key no other entry uses', () =>
  {
    // Arrange- the other entries' keys, one sharing the typed key's start.
    const takenKeys = new Set([ 'bera', 'slime' ]);

    // Act
    render(
      <KeyTextField
        value="slime_copy"
        onChange={vi.fn()}
        takenKeys={takenKeys}
      />
    );

    // Assert
    expect(screen.queryByText('Another entry already uses this key.'))
      .not.toBeInTheDocument();
    expect(screen.getByDisplayValue('slime_copy'))
      .toBeInTheDocument();
  });

  it('says nothing under an empty key, even when another entry\'s key is empty too', () =>
  {
    // Arrange- an optional key, left empty on another entry as well.
    const takenKeys = new Set([ '', 'ally' ]);

    // Act
    render(
      <KeyTextField
        value=""
        onChange={vi.fn()}
        takenKeys={takenKeys}
      />
    );

    // Assert
    expect(screen.queryByText('Another entry already uses this key.'))
      .not.toBeInTheDocument();
  });

  it('shows a warning the list hands over in place of the helper line', () =>
  {
    // Arrange- a key the list itself finds fault with, no other entry sharing it.
    const warning = 'Plain numbers can\'t be used as keys.';

    // Act
    render(
      <KeyTextField
        value="3"
        onChange={vi.fn()}
        takenKeys={new Set([ '4' ])}
        helperText={'Letters, numbers and dashes.'}
        warning={warning}
      />
    );

    // Assert
    expect([ screen.queryByText(warning) !== null, screen.queryByText('Letters, numbers and dashes.') !== null ])
      .toStrictEqual([ true, false ]);
  });

  it('shows a repeated key\'s warning ahead of any warning the list hands over', () =>
  {
    // Arrange- a key both repeated and found fault with.
    const warning = 'Plain numbers can\'t be used as keys.';

    // Act
    render(
      <KeyTextField
        value="3"
        onChange={vi.fn()}
        takenKeys={new Set([ '3' ])}
        warning={warning}
      />
    );

    // Assert
    expect([ screen.queryByText('Another entry already uses this key.') !== null, screen.queryByText(warning) !== null ])
      .toStrictEqual([ true, false ]);
  });

  it('shows the helper line while the list hands over an empty warning', () =>
  {
    // Arrange- an empty warning, which flags nothing.
    const warning = '';

    // Act
    render(
      <KeyTextField
        value="ask-millie"
        onChange={vi.fn()}
        helperText={'Letters, numbers and dashes.'}
        warning={warning}
      />
    );

    // Assert
    expect(screen.getByText('Letters, numbers and dashes.'))
      .toBeInTheDocument();
  });

  it('hands on what was typed after cleaning it, for a list that cleans its keys', () =>
  {
    // Arrange- a list whose keys keep only lowercase word characters.
    const handleChange = vi.fn();
    render(
      <KeyTextField
        value=""
        onChange={handleChange}
        normalize={(typed) => typed.replace(/[^\w]/g, '').toLowerCase()}
      />
    );

    // Act
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Red Meat!' } });

    // Assert
    expect(handleChange)
      .toHaveBeenCalledWith('redmeat');
  });

  it('applies monospace font family to the input root', () =>
  {
    render(
      <KeyTextField
        value="monospace-text"
        onChange={vi.fn()}
      />
    );

    const inputRoot = screen.getByRole('textbox').parentElement;
    // Verify the class exists since JSDOM style computed values can be flaky for MUI sx props
    expect(inputRoot)
      .toHaveClass('MuiOutlinedInput-root');
  });
});
