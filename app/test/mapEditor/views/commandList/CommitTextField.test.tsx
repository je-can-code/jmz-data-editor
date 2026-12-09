/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CommitTextField } from '../../../../src/mapEditor/views/commandList/CommitTextField.tsx';
import { saveThenClose } from '../../../../src/mapEditor/views/saveThenClose.ts';
import { createWindowTelling, WindowTellingContext } from '../../../../src/mapEditor/views/windowTelling.ts';

/*
 * A committing field hands a value over once the author is done with it, and a value refused stays in the field with why
 * beneath it, so nothing typed is lost to a refusal. The window around it is owed the same truth Save and close acts on:
 * each refusal counts as told, and stands for exactly as long as the field keeps it, so a Save and close pressed after
 * the author moved on finds it, and one pressed as the mended value is taken does not.
 */
describe('CommitTextField', () =>
{
  /**
   * Renders a field holding "Old" in a window, refusing anything longer than five letters.
   * @returns {object} The field, the window's telling, and every value handed over.
   */
  const renderField = () =>
  {
    const telling = createWindowTelling();
    const handedOver: string[] = [];
    render(
      <WindowTellingContext.Provider value={telling}>
        <CommitTextField
          label={'Name'}
          value={'Old'}
          onCommit={value =>
          {
            handedOver.push(value);
            return value.length > 5 ? 'Five letters at most.' : null;
          }}
        />
      </WindowTellingContext.Provider>
    );
    return { field: screen.getByLabelText('Name') as HTMLInputElement, telling, handedOver };
  };

  /**
   * Reads what the field says beneath it.
   * @param {HTMLElement} field The field.
   * @returns {string | null} The words, or null when it says nothing beneath it.
   */
  const describedBy = (field: HTMLElement): string | null =>
  {
    const id = field.getAttribute('aria-describedby');
    return id === null ? null : document.getElementById(id)?.textContent ?? null;
  };

  it('keeps a refused value in the field with why beneath it, told to the window and standing there', () =>
  {
    // Arrange.
    const { field, telling } = renderField();

    // Act.
    fireEvent.change(field, { target: { value: 'Far too long' } });
    fireEvent.blur(field);

    // Assert.
    expect([ field.value, describedBy(field), telling.told(), telling.standing().length ])
      .toStrictEqual([ 'Far too long', 'Five letters at most.', 1, 1 ]);
  });

  it('puts the author back in the field when its refusal is shown again', () =>
  {
    // Arrange: a refusal left standing, the author gone elsewhere.
    const { field, telling } = renderField();
    fireEvent.change(field, { target: { value: 'Far too long' } });
    fireEvent.blur(field);
    document.body.focus();

    // Act.
    const [ standing ] = telling.standing();
    standing.show();

    // Assert.
    expect(document.activeElement)
      .toBe(field);
  });

  it('lets Save and close go once the mended value is taken in the very press, the refusal gone with it', async () =>
  {
    // Arrange: refused, then mended back in the field, which keeps the focus.
    const { field, telling, handedOver } = renderField();
    field.focus();
    fireEvent.change(field, { target: { value: 'Far too long' } });
    fireEvent.blur(field);
    field.focus();
    fireEvent.change(field, { target: { value: 'Short' } });
    const save = vi.fn(async () => true);
    const close = vi.fn();

    // Act.
    await act(async () =>
    {
      await saveThenClose({ telling, save, close });
    });

    // Assert.
    expect([ handedOver, telling.standing().length, save.mock.calls.length, close.mock.calls.length ])
      .toStrictEqual([ [ 'Far too long', 'Short' ], 0, 1, 1 ]);
  });

  it('puts the command\'s value back on Escape, and the refusal stands no more', () =>
  {
    // Arrange: a refusal standing.
    const { field, telling } = renderField();
    fireEvent.change(field, { target: { value: 'Far too long' } });
    fireEvent.blur(field);

    // Act.
    fireEvent.keyDown(field, { key: 'Escape' });

    // Assert.
    expect([ field.value, describedBy(field), telling.standing().length ])
      .toStrictEqual([ 'Old', null, 0 ]);
  });

  it('hands nothing over for a value typed back to the command\'s own, and the refusal stands no more', () =>
  {
    // Arrange: a refusal standing.
    const { field, telling, handedOver } = renderField();
    fireEvent.change(field, { target: { value: 'Far too long' } });
    fireEvent.blur(field);

    // Act.
    fireEvent.change(field, { target: { value: 'Old' } });
    fireEvent.blur(field);

    // Assert.
    expect([ handedOver, describedBy(field), telling.standing().length ])
      .toStrictEqual([ [ 'Far too long' ], null, 0 ]);
  });
});
