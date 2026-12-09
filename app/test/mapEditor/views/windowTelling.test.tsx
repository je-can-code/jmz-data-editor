/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  createWindowTelling,
  useBoxRefusal,
  useToldMessage,
  useWindowTelling,
  WindowTellingContext,
  type WindowTelling,
} from '../../../src/mapEditor/views/windowTelling.ts';

/*
 * A window's telling is what Save and close reads before it closes anything, so it owes the window an exact count of
 * everything told, wherever in the window it was told, and an exact list of the boxes still holding a value they refused.
 * A message counts once for each time it is set, and never for being cleared. A box's refusal stands from the moment it is
 * set until the moment it is cleared, replaced or the box goes, never a render later, since Save and close looks within
 * the very press that may have cleared it; showing it puts the author back in the box. Outside any window, telling goes
 * nowhere, and the message is shown all the same.
 */
describe('windowTelling', () =>
{
  afterEach(() =>
  {
    document.body.innerHTML = '';
  });

  /**
   * Hands a telling down to what a hook renders in, as a window does.
   * @param {WindowTelling} telling The window's telling.
   * @returns {React.FC<{ children: React.ReactNode }>} The wrapper.
   */
  const inWindow = (telling: WindowTelling) =>
  {
    const Wrapper = (props: { readonly children: React.ReactNode }) => (
      <WindowTellingContext.Provider value={telling}>{props.children}</WindowTellingContext.Provider>
    );
    return Wrapper;
  };

  /**
   * A box on the page, as a refusal's box.
   * @returns {React.RefObject<HTMLInputElement | null>} The box.
   */
  const boxOnPage = (): React.RefObject<HTMLInputElement | null> =>
  {
    const input = document.createElement('input');
    document.body.append(input);
    return { current: input };
  };

  describe('createWindowTelling', () =>
  {
    it('counts each thing told, from nothing', () =>
    {
      // Arrange.
      const telling = createWindowTelling();
      const before = telling.told();

      // Act.
      telling.tell();
      telling.tell();

      // Assert.
      expect([ before, telling.told() ])
        .toStrictEqual([ 0, 2 ]);
    });

    it('lists what stands, longest standing first, until each one\'s own release', () =>
    {
      // Arrange: three refusals stood, the middle one then released.
      const telling = createWindowTelling();
      const shown: string[] = [];
      telling.stand(() => shown.push('first'));
      const releaseSecond = telling.stand(() => shown.push('second'));
      telling.stand(() => shown.push('third'));

      // Act.
      releaseSecond();
      telling.standing().forEach(standing => standing.show());

      // Assert.
      expect(shown)
        .toStrictEqual([ 'first', 'third' ]);
    });
  });

  describe('useWindowTelling', () =>
  {
    it('gives the window the same telling for as long as it lasts', () =>
    {
      // Arrange.
      const { result, rerender } = renderHook(() => useWindowTelling());
      const first = result.current;

      // Act.
      rerender();

      // Assert.
      expect(result.current)
        .toBe(first);
    });
  });

  describe('useToldMessage', () =>
  {
    it('shows each message set, counting it as told by the window, and counts nothing for clearing it', () =>
    {
      // Arrange.
      const telling = createWindowTelling();
      const { result } = renderHook(() => useToldMessage(), { wrapper: inWindow(telling) });

      // Act.
      act(() => result.current[1]('The clipboard refused.'));
      act(() => result.current[1](null));
      act(() => result.current[1]('Nothing moved.'));

      // Assert.
      expect([ result.current[0], telling.told() ])
        .toStrictEqual([ 'Nothing moved.', 2 ]);
    });
  });

  describe('useBoxRefusal', () =>
  {
    it('tells a refusal and stands it, showing it putting the author back in the box', () =>
    {
      // Arrange.
      const telling = createWindowTelling();
      const box = boxOnPage();
      const { result } = renderHook(() => useBoxRefusal(box), { wrapper: inWindow(telling) });

      // Act.
      act(() => result.current[1]('Too long.'));
      const [ standing ] = telling.standing();
      standing.show();

      // Assert.
      expect([ result.current[0], telling.told(), telling.standing().length, document.activeElement === box.current ])
        .toStrictEqual([ 'Too long.', 1, 1, true ]);
    });

    it('stands no more the moment the refusal is cleared, before the box draws again', () =>
    {
      // Arrange: a refusal standing.
      const telling = createWindowTelling();
      const { result } = renderHook(() => useBoxRefusal(boxOnPage()), { wrapper: inWindow(telling) });
      act(() => result.current[1]('Too long.'));

      // Act: cleared, and looked at within the same moment.
      let standingThen = -1;
      act(() =>
      {
        result.current[1](null);
        standingThen = telling.standing().length;
      });

      // Assert: nothing told for the clearing either.
      expect([ standingThen, result.current[0], telling.told() ])
        .toStrictEqual([ 0, null, 1 ]);
    });

    it('stands a second refusal in place of the first, telling both', () =>
    {
      // Arrange: a refusal standing.
      const telling = createWindowTelling();
      const { result } = renderHook(() => useBoxRefusal(boxOnPage()), { wrapper: inWindow(telling) });
      act(() => result.current[1]('Too long.'));

      // Act.
      act(() => result.current[1]('Still too long.'));

      // Assert.
      expect([ result.current[0], telling.told(), telling.standing().length ])
        .toStrictEqual([ 'Still too long.', 2, 1 ]);
    });

    it('takes the refusal away with the box when the box goes', () =>
    {
      // Arrange: a refusal standing.
      const telling = createWindowTelling();
      const { result, unmount } = renderHook(() => useBoxRefusal(boxOnPage()), { wrapper: inWindow(telling) });
      act(() => result.current[1]('Too long.'));
      const standingBefore = telling.standing().length;

      // Act.
      unmount();

      // Assert.
      expect([ standingBefore, telling.standing().length ])
        .toStrictEqual([ 1, 0 ]);
    });

    it('shows a refusal outside any window all the same, kept by nothing', () =>
    {
      // Arrange: no window around the box.
      const { result } = renderHook(() => useBoxRefusal(boxOnPage()));

      // Act.
      act(() => result.current[1]('Too long.'));
      const [ refused ] = result.current;
      act(() => result.current[1](null));

      // Assert.
      expect([ refused, result.current[0] ])
        .toStrictEqual([ 'Too long.', null ]);
    });
  });
});
