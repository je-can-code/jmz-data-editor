/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveThenClose } from '../../../src/mapEditor/views/saveThenClose.ts';
import { createWindowTelling, type WindowTelling } from '../../../src/mapEditor/views/windowTelling.ts';

/*
 * Save and close owes the author a window that closes only when closing loses nothing. Whatever is being typed is handed
 * over first, and a value the window refuses on the way keeps it open, saving nothing, since the refused value lives only
 * in its box or in a notice saying why. A value refused before the press and still standing in its box keeps the window
 * open as well, saving nothing, and puts the author back in that box, the one that has stood longest. A save held back or
 * failed keeps the window open too. A save that lands closes it, but never before the write has landed, or the window
 * would take its own report of a failed write away with it.
 */
describe('saveThenClose', () =>
{
  afterEach(() =>
  {
    document.body.innerHTML = '';
  });

  /**
   * A box being typed in, holding the focus, which hands its value over as it loses the focus, as the editor's boxes do;
   * a value the window refuses has the window tell why.
   * @param {WindowTelling} telling The window's telling.
   * @param {boolean} refuses Whether the window refuses what was typed.
   * @returns {object} How many times the box handed its value over.
   */
  const typingIn = (telling: WindowTelling, refuses: boolean) =>
  {
    let handedOver = 0;
    const box = document.createElement('input');
    box.addEventListener('blur', () =>
    {
      handedOver += 1;
      if (refuses)
      {
        telling.tell();
      }
    });
    document.body.append(box);
    box.focus();
    return { handedOver: () => handedOver };
  };

  it('hands over what is being typed, then saves, closing once the save has landed and never before', async () =>
  {
    // Arrange: a box being typed in, and a save that waits until told to land.
    const telling = createWindowTelling();
    const box = typingIn(telling, false);
    let land: (landed: boolean) => void = () => undefined;
    const save = vi.fn(() => new Promise<boolean>(resolve =>
    {
      land = resolve;
    }));
    const close = vi.fn();

    // Act: pressed, then the save lands.
    const closing = saveThenClose({ telling, save, close });
    const meanwhile = [ box.handedOver(), save.mock.calls.length, close.mock.calls.length ];
    land(true);
    await closing;

    // Assert: handed over and saving before anything closed; closed once, after.
    expect([ meanwhile, close.mock.calls.length ])
      .toStrictEqual([ [ 1, 1, 0 ], 1 ]);
  });

  it('stays open when the save does not land', async () =>
  {
    // Arrange: nothing being typed, and a save held back or failed.
    const save = vi.fn(async () => false);
    const close = vi.fn();

    // Act.
    await saveThenClose({ telling: createWindowTelling(), save, close });

    // Assert.
    expect([ save.mock.calls.length, close.mock.calls.length ])
      .toStrictEqual([ 1, 0 ]);
  });

  it('stays open, saving nothing, when what was being typed is refused', async () =>
  {
    // Arrange: a box whose value the window refuses, and a save that would land.
    const telling = createWindowTelling();
    const box = typingIn(telling, true);
    const save = vi.fn(async () => true);
    const close = vi.fn();

    // Act.
    await saveThenClose({ telling, save, close });

    // Assert: the value was handed over and refused, so nothing was saved and the window stays.
    expect([ box.handedOver(), save.mock.calls.length, close.mock.calls.length ])
      .toStrictEqual([ 1, 0, 0 ]);
  });

  it('stays open, saving nothing, when a value refused earlier still stands, putting the author back in the box', async () =>
  {
    // Arrange: one refusal taken back before the press, then two still standing, and a save that would land.
    const telling = createWindowTelling();
    const shown: string[] = [];
    const takenBack = telling.stand(() => shown.push('taken back'));
    takenBack();
    telling.stand(() => shown.push('first'));
    telling.stand(() => shown.push('second'));
    const save = vi.fn(async () => true);
    const close = vi.fn();

    // Act.
    await saveThenClose({ telling, save, close });

    // Assert: only the box that has stood longest is shown again.
    expect([ shown, save.mock.calls.length, close.mock.calls.length ])
      .toStrictEqual([ [ 'first' ], 0, 0 ]);
  });
});
