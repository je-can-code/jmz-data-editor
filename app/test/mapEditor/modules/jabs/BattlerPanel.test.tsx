/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { RmmzMapEvent } from '../../../../src/mapEditor/core/model/rmmzTypes.ts';
import type { BattlerChange } from '../../../../src/mapEditor/modules/jabs/battlerEdits.ts';
import { BattlerPanel } from '../../../../src/mapEditor/modules/jabs/BattlerPanel.tsx';
import { battlerSetupOf, type BattlerSetup } from '../../../../src/mapEditor/modules/jabs/battlerSetup.ts';
import { createWindowTelling, WindowTellingContext } from '../../../../src/mapEditor/views/windowTelling.ts';
import { comment, later, needler } from '../../support/copyFixtures.ts';

/*
 * The battler panel's boxes, its numbers and its motions' settings, hand a change on only once the author is done with
 * one, and what the change refuses stays in the box as typed, marked, standing refused in the window the panel sits in.
 * A Save and close pressed after the author moved on then puts them back in the box, where why still shows, rather than
 * closing the window over what was typed. The refusal goes the moment nothing refused is left in the box: once the
 * change takes what is typed over it, once it is typed back to what the page holds, once Escape puts that back, or once
 * the page changes from elsewhere, such as an undo or another window. A refusal left standing past any of those would
 * hold every later Save and close open for nothing.
 */
describe('BattlerPanel', () =>
{
  /**
   * What the panel reads the needler with: J-ABS's defaults, and J-Motion on, so the needler's stretch shows.
   */
  const SETUP: BattlerSetup = { ...battlerSetupOf(new Map(), null, () => []), motions: true };

  /**
   * What a refused change hands back.
   */
  const REFUSED = 'Not that one.';

  /**
   * Renders the panel for a battler's page inside a window hearing it, each change answered as given.
   * @param {(change: BattlerChange) => string | null} answer What each change hands back: why it is refused, or null.
   * @param {RmmzMapEvent} battler The battler; by default the needler, its sight 4, its stretch written with no settings.
   * @returns {object} The window's telling, every change handed on, and a way to show the battler changed from elsewhere.
   */
  const renderPanel = (answer: (change: BattlerChange) => string | null, battler: RmmzMapEvent = needler()) =>
  {
    const telling = createWindowTelling();
    const onChange = vi.fn(answer);
    const panel = (shown: RmmzMapEvent) => (
      <WindowTellingContext.Provider value={telling}>
        <BattlerPanel battlers={[ { event: shown, pageIndex: 0 } ]} setup={SETUP} enemies={[]} stateNames={null} onChange={onChange} onOpenEnemy={vi.fn()}/>
      </WindowTellingContext.Provider>
    );
    const { rerender } = render(panel(battler));
    return { telling, onChange, showChanged: (changed: RmmzMapEvent) => rerender(panel(changed)) };
  };

  /**
   * Builds an answer refusing the first change handed on and taking every one after it.
   * @returns {(change: BattlerChange) => string | null} The answer.
   */
  const refusingTheFirst = () => vi.fn<(change: BattlerChange) => string | null>()
    .mockReturnValueOnce(REFUSED)
    .mockReturnValue(null);

  /**
   * Types into a box and leaves it, as an author tabbing on does.
   * @param {HTMLInputElement} box The box.
   * @param {string} text What is typed.
   */
  const typeAndLeave = (box: HTMLInputElement, text: string) =>
  {
    act(() => box.focus());
    fireEvent.change(box, { target: { value: text } });
    act(() => box.blur());
  };

  it('keeps a number the change refuses in its box, marked and standing refused, where showing it puts the author back', () =>
  {
    // Arrange: every change refused.
    const { telling, onChange } = renderPanel(() => REFUSED);
    const sight = screen.getByLabelText('Sight') as HTMLInputElement;

    // Act: 9 typed for the sight and the box left, then the refusal shown, as a Save and close would.
    typeAndLeave(sight, '9');
    const leftBox = document.activeElement !== sight;
    act(() => telling.standing()[0].show());

    // Assert: the 9 handed on and refused, told once, still in the box and marked, and the author back in the box.
    expect([ onChange.mock.calls, telling.told(), telling.standing().length, sight.value, sight.getAttribute('aria-invalid'), leftBox, document.activeElement === sight ])
      .toStrictEqual([ [ [ { row: 'sight', value: 9 } ] ], 1, 1, '9', 'true', true, true ]);
  });

  it('puts the number the page holds back on Escape, and the refusal with it', () =>
  {
    // Arrange: 9 typed for the sight and refused.
    const { telling } = renderPanel(() => REFUSED);
    const sight = screen.getByLabelText('Sight') as HTMLInputElement;
    typeAndLeave(sight, '9');

    // Act.
    fireEvent.keyDown(sight, { key: 'Escape' });

    // Assert: the needler's own 4 back, unmarked, and nothing left standing.
    expect([ sight.value, sight.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ '4', 'false', 0 ]);
  });

  it('lets a refused number go once the change takes another typed over it', () =>
  {
    // Arrange: 9 typed for the sight and refused; the next change is taken.
    const { telling, onChange } = renderPanel(refusingTheFirst());
    const sight = screen.getByLabelText('Sight') as HTMLInputElement;
    typeAndLeave(sight, '9');

    // Act.
    typeAndLeave(sight, '7');

    // Assert: both handed on, the 7 unmarked, and nothing left standing.
    expect([ onChange.mock.calls, sight.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ [ [ { row: 'sight', value: 9 } ], [ { row: 'sight', value: 7 } ] ], 'false', 0 ]);
  });

  it('lets a refused number go when it is typed back to the one the page holds, handing nothing on', () =>
  {
    // Arrange: 9 typed for the sight and refused.
    const { telling, onChange } = renderPanel(() => REFUSED);
    const sight = screen.getByLabelText('Sight') as HTMLInputElement;
    typeAndLeave(sight, '9');

    // Act.
    typeAndLeave(sight, '4');

    // Assert: the 9 alone handed on, the 4 unmarked, and nothing left standing.
    expect([ onChange.mock.calls.length, sight.value, sight.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ 1, '4', 'false', 0 ]);
  });

  it('lets a refused number go when the page changes from elsewhere, showing the number it holds now', () =>
  {
    // Arrange: 9 typed for the sight and refused, then the sight made 6 elsewhere, as an undo or another window would.
    const { telling, showChanged } = renderPanel(() => REFUSED);
    const sight = screen.getByLabelText('Sight') as HTMLInputElement;
    typeAndLeave(sight, '9');
    const changed = needler();
    changed.pages[0].list[1] = later('<sight:6>');

    // Act.
    showChanged(changed);

    // Assert.
    expect([ sight.value, sight.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ '6', 'false', 0 ]);
  });

  it('keeps a motion setting the change refuses in its box, marked and standing refused, where showing it puts the author back', () =>
  {
    // Arrange: every change refused.
    const { telling, onChange } = renderPanel(() => REFUSED);
    const cycle = screen.getByLabelText('Cycle (frames)') as HTMLInputElement;

    // Act: a cycle typed and the box left, then the refusal shown, as a Save and close would.
    typeAndLeave(cycle, 'soon');
    const leftBox = document.activeElement !== cycle;
    act(() => telling.standing()[0].show());

    // Assert: the stretch handed on with the cycle and refused, told once, still in the box and marked, and the author
    // back in the box.
    expect([ onChange.mock.calls, telling.told(), telling.standing().length, cycle.value, cycle.getAttribute('aria-invalid'), leftBox, document.activeElement === cycle ])
      .toStrictEqual([ [ [ { row: 'motion', motion: 0, value: { type: 'stretch', values: [ null, 'soon' ], sync: false } } ] ], 1, 1, 'soon', 'true', true, true ]);
  });

  it('puts back what the motion line writes on Escape, and the refusal with it', () =>
  {
    // Arrange: a cycle typed and refused.
    const { telling } = renderPanel(() => REFUSED);
    const cycle = screen.getByLabelText('Cycle (frames)') as HTMLInputElement;
    typeAndLeave(cycle, 'soon');

    // Act.
    fireEvent.keyDown(cycle, { key: 'Escape' });

    // Assert: the box empty again, the line writing no cycle, unmarked, and nothing left standing.
    expect([ cycle.value, cycle.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ '', 'false', 0 ]);
  });

  it('lets a refused motion setting go once the change takes another typed over it', () =>
  {
    // Arrange: a cycle typed and refused; the next change is taken.
    const { telling, onChange } = renderPanel(refusingTheFirst());
    const cycle = screen.getByLabelText('Cycle (frames)') as HTMLInputElement;
    typeAndLeave(cycle, 'soon');

    // Act.
    typeAndLeave(cycle, '90');

    // Assert: both handed on, the 90 unmarked, and nothing left standing.
    expect([ onChange.mock.calls.length, cycle.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ 2, 'false', 0 ]);
  });

  it('lets a refused motion setting go when it is typed back to what the line writes, handing nothing on', () =>
  {
    // Arrange: a cycle typed and refused.
    const { telling, onChange } = renderPanel(() => REFUSED);
    const cycle = screen.getByLabelText('Cycle (frames)') as HTMLInputElement;
    typeAndLeave(cycle, 'soon');

    // Act: the box emptied again, the line writing no cycle.
    typeAndLeave(cycle, '');

    // Assert: the refused cycle alone handed on, unmarked, and nothing left standing.
    expect([ onChange.mock.calls.length, cycle.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ 1, 'false', 0 ]);
  });

  it('lets a refused motion setting go when the line changes from elsewhere, showing what it writes now', () =>
  {
    // Arrange: a cycle typed and refused, then the stretch given a cycle of 90 elsewhere, as an undo or another window
    // would.
    const { telling, showChanged } = renderPanel(() => REFUSED);
    const cycle = screen.getByLabelText('Cycle (frames)') as HTMLInputElement;
    typeAndLeave(cycle, 'soon');
    const changed = needler();
    changed.pages[0].list[3] = comment('<motion:[stretch, 0.1, 90]>');

    // Act.
    showChanged(changed);

    // Assert.
    expect([ cycle.value, cycle.getAttribute('aria-invalid'), telling.standing().length ])
      .toStrictEqual([ '90', 'false', 0 ]);
  });
});
