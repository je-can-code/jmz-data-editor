import { describe, expect, it, vi } from 'vitest';
import {
  openDataEditor,
  openMapEditor,
  WindowShell,
  type OpenBrowserWindow,
  type PlayResult,
  type ScreenRoom,
} from '../../../../src/core/infrastructure/shell/WindowShell.ts';
import { MemoryChannelNetwork } from '../../../mapEditor/support/standIns.ts';

/*
 * A page opens other windows through the NW.js shell when it is there, and by itself when it is not. The shell
 * owes pages one thing above all: the choice between the two is already made when a button is clicked, since a
 * browser only lets a page open a window from inside the click. So the page asks "hello" as it starts, and the
 * shell's "shell-ready" settles it. Under the shell, a request goes out on the channel with an absolute URL on the
 * page's own origin; without it, the browser opens the window, and a second request for the same window brings
 * the open one forward instead of reloading it and losing what it holds. Either way, a window never opens larger than
 * the page's screen holds: one asking for more opens as wide as the screen and eighty pixels shorter than it, room for
 * the title bar and panels the desktop draws, which a page cannot measure, so all of it lands on the screen.
 */
describe('WindowShell', () =>
{
  const ORIGIN = 'http://127.0.0.1:18150';

  /**
   * A browser window stand-in that remembers the windows it opened by name.
   * @returns {{ openWindow: OpenBrowserWindow, windows: Map<string, { location: { href: string }, focus: () => void }> }} The opener and its windows.
   */
  const buildBrowser = () =>
  {
    const windows = new Map<string, { location: { href: string }; focus: ReturnType<typeof vi.fn> }>();
    const openWindow: OpenBrowserWindow = (_url, name) =>
    {
      const existing = windows.get(name);
      if (existing !== undefined)
      {
        return existing as unknown as Window;
      }

      const created = { location: { href: 'about:blank' }, focus: vi.fn() };
      windows.set(name, created);
      return created as unknown as Window;
    };

    return { openWindow, windows };
  };

  /**
   * A page's shell and the NW.js shell's end of the channel.
   * @param {ScreenRoom} [screen] The screen the page is on, left out for a page with none to read.
   * @returns {object} The network, the page's shell, the relay's channel and the browser.
   */
  const buildShell = (screen?: ScreenRoom) =>
  {
    const network = new MemoryChannelNetwork();
    const relay = network.open('jmz-shell');
    const heard: unknown[] = [];
    relay.addEventListener('message', event => heard.push(event.data));
    const browser = buildBrowser();
    const replies: ReturnType<MemoryChannelNetwork['open']>[] = [];
    const openChannel = (name: string) =>
    {
      const channel = network.open(name);
      replies.push(channel);
      return channel;
    };
    const shell = new WindowShell({ channel: network.open('jmz-shell'), origin: ORIGIN, openWindow: browser.openWindow, openChannel, screen });
    return { network, relay, heard, browser, shell, replies };
  };

  /**
   * A page's shell the NW.js shell has answered, its hello already heard and set aside, so only what the page asks
   * from here on is heard.
   * @param {ScreenRoom} screen The screen the page is on.
   * @returns {object} What buildShell gives.
   */
  const buildRelayedShell = (screen: ScreenRoom) =>
  {
    const built = buildShell(screen);
    built.network.flush();
    built.relay.postMessage({ type: 'shell-ready' });
    built.network.flush();
    built.heard.length = 0;
    return built;
  };

  it('asks whether the NW.js shell is there as soon as it starts', () =>
  {
    // Arrange: the page's shell, built above.
    const { network, heard } = buildShell();

    // Act.
    network.flush();

    // Assert.
    expect(heard)
      .toStrictEqual([ { type: 'hello' } ]);
  });

  it('hands windows to the NW.js shell once it answers, as absolute URLs on the page\'s origin', () =>
  {
    // Arrange.
    const { network, relay, heard, browser, shell } = buildShell();
    network.flush();
    relay.postMessage({ type: 'shell-ready' });
    network.flush();
    heard.length = 0;

    // Act.
    const result = openMapEditor(shell);
    network.flush();

    // Assert.
    expect([ shell.isRelayed, result, heard, browser.windows.size ])
      .toStrictEqual([ true, 'relayed', [ { type: 'open', url: `${ORIGIN}/map.html`, width: 1600, height: 1000 } ], 0 ]);
  });

  it('ignores anything on the channel but the shell\'s answer', () =>
  {
    // Arrange.
    const { network, relay, shell } = buildShell();

    // Act.
    relay.postMessage({ type: 'open', url: 'x' });
    relay.postMessage(null);
    relay.postMessage('shell-ready');
    network.flush();

    // Assert.
    expect(shell.isRelayed)
      .toBe(false);
  });

  it('opens the window itself where nothing answers', () =>
  {
    // Arrange.
    const { browser, shell } = buildShell();

    // Act.
    const result = openDataEditor(shell);

    // Assert.
    expect([ result, browser.windows.get('jmz-data-editor')?.location.href ])
      .toStrictEqual([ 'opened', `${ORIGIN}/` ]);
  });

  it('brings an open window forward instead of reloading it', () =>
  {
    // Arrange.
    const { browser, shell } = buildShell();
    openMapEditor(shell);

    // Act.
    const result = openMapEditor(shell);

    // Assert.
    const window = browser.windows.get('jmz-map-editor');
    expect([ result, window?.location.href, window?.focus.mock.calls.length ])
      .toStrictEqual([ 'focused', `${ORIGIN}/map.html`, 1 ]);
  });

  it('reports a window the browser refused to open', () =>
  {
    // Arrange.
    const shell = new WindowShell({ channel: null, origin: ORIGIN, openWindow: () => null });

    // Act.
    const result = openMapEditor(shell);

    // Assert.
    expect(result)
      .toBe('blocked');
  });

  it('asks the browser for a sized popup only when a size is given', () =>
  {
    // Arrange.
    const openWindow = vi.fn<OpenBrowserWindow>(() => null);
    const shell = new WindowShell({ channel: null, origin: ORIGIN, openWindow });

    // Act.
    shell.open({ path: '/a', name: 'a', width: 800, height: 600 });
    shell.open({ path: '/b', name: 'b' });

    // Assert.
    expect(openWindow.mock.calls)
      .toStrictEqual([ [ '', 'a', 'popup,width=800,height=600' ], [ '', 'b', '' ] ]);
  });

  it('hands the NW.js shell a window asking for more than the screen holds at the size the screen allows, and one within it at its own', () =>
  {
    // Arrange: a screen 1500 wide and 900 tall, which leaves a window 820 of its height.
    const { network, heard, shell } = buildRelayedShell({ availWidth: 1500, availHeight: 900 });

    // Act: the map editor asks for 1600 by 1000, and a smaller window fits as it is.
    openMapEditor(shell);
    shell.open({ path: '/a', name: 'a', width: 1240, height: 800 });
    network.flush();

    // Assert.
    expect(heard)
      .toStrictEqual([
        { type: 'open', url: `${ORIGIN}/map.html`, width: 1500, height: 820 },
        { type: 'open', url: `${ORIGIN}/a`, width: 1240, height: 800 },
      ]);
  });

  it('asks the browser for a popup no larger than the screen holds, and for none when no size is given', () =>
  {
    // Arrange.
    const openWindow = vi.fn<OpenBrowserWindow>(() => null);
    const shell = new WindowShell({ channel: null, origin: ORIGIN, openWindow, screen: { availWidth: 1500, availHeight: 900 } });

    // Act.
    shell.open({ path: '/a', name: 'a', width: 1600, height: 1000 });
    shell.open({ path: '/b', name: 'b' });

    // Assert.
    expect(openWindow.mock.calls)
      .toStrictEqual([ [ '', 'a', 'popup,width=1500,height=820' ], [ '', 'b', '' ] ]);
  });

  it('reads the screen as each window opens, so a page moved to a smaller screen opens windows to fit that one', () =>
  {
    // Arrange: a page on a large screen.
    const screen = { availWidth: 2560, availHeight: 1440 };
    const { network, heard, shell } = buildRelayedShell(screen);
    openMapEditor(shell);

    // Act: the page's window moves to a smaller screen, and opens another.
    screen.availWidth = 1500;
    screen.availHeight = 900;
    openDataEditor(shell);
    network.flush();

    // Assert.
    expect(heard)
      .toStrictEqual([
        { type: 'open', url: `${ORIGIN}/map.html`, width: 1600, height: 1000 },
        { type: 'open', url: `${ORIGIN}/`, width: 1500, height: 820 },
      ]);
  });

  it('stops listening once closed', () =>
  {
    // Arrange.
    const { network, relay, shell } = buildShell();

    // Act.
    shell.close();
    relay.postMessage({ type: 'shell-ready' });
    network.flush();

    // Assert.
    expect(shell.isRelayed)
      .toBe(false);
  });

  it('tells whoever follows it when the NW.js shell answers, once, and no one who stopped following', () =>
  {
    // Arrange: one view following, and one that stopped before the answer came.
    const { network, relay, shell } = buildShell();
    const told: string[] = [];
    shell.subscribe(() => told.push('following'));
    const stop = shell.subscribe(() => told.push('stopped'));
    stop();

    // Act: the shell answers twice, as it does once when it starts and again for a hello.
    relay.postMessage({ type: 'shell-ready' });
    relay.postMessage({ type: 'shell-ready' });
    network.flush();

    // Assert.
    expect([ shell.isRelayed, told ])
      .toStrictEqual([ true, [ 'following' ] ]);
  });

  /*
   * Play starts the open project's game, which only the NW.js shell can do: a page has no way to start a program. So a
   * page with no shell says unavailable at once and asks nothing. Under the shell, a Play opens a reply channel of its
   * own under a random name before it asks, and takes the answer from there alone, never from the shell channel every
   * window hears, closing the channel once the Play is over. The shell first asks the API which project is open and then
   * watches the new game for a second, so the page waits five seconds, well past the clipboard's two; a shell that never
   * answers costs those five seconds, never a hang, and comes to unavailable.
   */
  describe('play', () =>
  {
    /**
     * A page's shell the NW.js shell has answered.
     * @returns {ReturnType<typeof buildShell>} The shell, with the channel's traffic so far cleared.
     */
    const relayedShell = () =>
    {
      const built = buildShell();
      built.network.flush();
      built.relay.postMessage({ type: 'shell-ready' });
      built.network.flush();
      built.heard.length = 0;
      return built;
    };

    it('answers unavailable at once, asking nothing, where no NW.js shell answered', async () =>
    {
      // Arrange: a page in a plain browser, its hello unanswered.
      const { network, heard, shell, replies } = buildShell();
      network.flush();
      heard.length = 0;

      // Act.
      const result = await shell.play();
      network.flush();

      // Assert.
      expect([ result, heard, replies.length ])
        .toStrictEqual([ 'unavailable', [], 0 ]);
    });

    it('asks the NW.js shell to play, naming a reply channel no other window knows, and nothing more', () =>
    {
      // Arrange.
      const { network, heard, shell } = relayedShell();

      // Act.
      shell.play().catch(() => undefined);
      network.flush();

      // Assert: a plain play names no start, so the game starts where the database says.
      const [ request ] = heard as { type: string; replyTo: string }[];
      expect([ heard.length, Object.keys(request), request.type, /^jmz-play-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(request.replyTo) ])
        .toStrictEqual([ 1, [ 'type', 'replyTo' ], 'play', true ]);
    });

    it('asks the NW.js shell to play from a tile, carrying where the new game begins, and takes its answer', async () =>
    {
      // Arrange.
      const { network, heard, shell } = relayedShell();
      const playing = shell.playFrom({ mapId: 476, x: 17, y: 20 });
      network.flush();
      const [ request ] = heard as { type: string; replyTo: string; start: unknown }[];

      // Act.
      network.open(request.replyTo)
        .postMessage({ type: 'play-result', result: 'already-running' });
      network.flush();
      const result = await playing;

      // Assert.
      expect([ heard.length, request.type, /^jmz-play-[0-9a-f-]{36}$/u.test(request.replyTo), request.start, result ])
        .toStrictEqual([ 1, 'play', true, { mapId: 476, x: 17, y: 20 }, 'already-running' ]);
    });

    it('answers a play from a tile unavailable at once, asking nothing, where no NW.js shell answered', async () =>
    {
      // Arrange: a page in a plain browser, its hello unanswered.
      const { network, heard, shell, replies } = buildShell();
      network.flush();
      heard.length = 0;

      // Act.
      const result = await shell.playFrom({ mapId: 476, x: 17, y: 20 });
      network.flush();

      // Assert.
      expect([ result, heard, replies.length ])
        .toStrictEqual([ 'unavailable', [], 0 ]);
    });

    it('takes each of the shell\'s answers from its own reply channel, and closes the reply channel', async () =>
    {
      // Arrange: four Plays, each to be answered with a different one of the shell's results.
      const { network, heard, shell, replies } = relayedShell();
      const answers: PlayResult[] = [ 'started', 'already-running', 'not-a-game', 'failed' ];
      const playing = answers.map(() => shell.play());
      network.flush();
      const requests = heard as { replyTo: string }[];

      // Act.
      requests.forEach((request, index) => network.open(request.replyTo).postMessage({ type: 'play-result', result: answers[index] }));
      network.flush();
      const results = await Promise.all(playing);

      // Assert.
      expect([ results, replies.map(reply => reply.closed) ])
        .toStrictEqual([ [ 'started', 'already-running', 'not-a-game', 'failed' ], [ true, true, true, true ] ]);
    });

    it('waits up to five seconds for the answer, far past a clipboard read\'s wait', async () =>
    {
      // Arrange.
      vi.useFakeTimers();
      try
      {
        const { network, heard, shell } = relayedShell();
        let settled: PlayResult | null = null;
        const playing = shell.play().then(result =>
        {
          settled = result;
          return result;
        });
        network.flush();
        const [ request ] = heard as { replyTo: string }[];

        // Act: the answer comes a moment before five seconds are up.
        await vi.advanceTimersByTimeAsync(4_999);
        const before = settled;
        network.open(request.replyTo).postMessage({ type: 'play-result', result: 'started' });
        network.flush();
        const result = await playing;

        // Assert.
        expect([ before, result ])
          .toStrictEqual([ null, 'started' ]);
      }
      finally
      {
        vi.useRealTimers();
      }
    });

    it('comes to unavailable when the NW.js shell does not answer in time, and closes the reply channel', async () =>
    {
      // Arrange.
      vi.useFakeTimers();
      try
      {
        const { shell, replies } = relayedShell();

        // Act.
        const playing = shell.play();
        await vi.advanceTimersByTimeAsync(5_000);
        const result = await playing;

        // Assert.
        expect([ result, replies.map(reply => reply.closed) ])
          .toStrictEqual([ 'unavailable', [ true ] ]);
      }
      finally
      {
        vi.useRealTimers();
      }
    });

    it('passes over an answer said on the shell channel, and anything on its reply channel that is not the shell\'s answer', async () =>
    {
      // Arrange.
      vi.useFakeTimers();
      try
      {
        const { network, relay, heard, shell } = relayedShell();
        const playing = shell.play();
        network.flush();
        const [ request ] = heard as { replyTo: string }[];
        const reply = network.open(request.replyTo);

        // Act: the shell's answer said where every window hears it, then near misses of it on the reply channel.
        relay.postMessage({ type: 'play-result', result: 'started' });
        reply.postMessage({ type: 'play-result', result: 'exploded' });
        reply.postMessage({ type: 'clipboard-text', text: 'started' });
        reply.postMessage('started');
        reply.postMessage(null);
        network.flush();
        await vi.advanceTimersByTimeAsync(5_000);
        const result = await playing;

        // Assert.
        expect(result)
          .toBe('unavailable');
      }
      finally
      {
        vi.useRealTimers();
      }
    });

    it('answers unavailable at once, opening no reply channel, once the page has stopped listening for the shell', async () =>
    {
      // Arrange: a page the NW.js shell answered, which then stopped listening, as a page does as it goes.
      vi.useFakeTimers();
      try
      {
        const { shell, replies } = relayedShell();
        shell.close();
        let settled: PlayResult | null = null;

        // Act: a Play, with no time let pass at all.
        shell.play().then(result =>
        {
          settled = result;
          return result;
        });
        await vi.advanceTimersByTimeAsync(0);

        // Assert: still counted as answered, so only the closed channel can have stopped the Play, and nothing waited.
        expect([ shell.isRelayed, settled, replies.length ])
          .toStrictEqual([ true, 'unavailable', 0 ]);
      }
      finally
      {
        vi.useRealTimers();
      }
    });

    it('answers unavailable under the shell where it cannot open a reply channel', async () =>
    {
      // Arrange: a shell that answers, but no way to open a channel of the page's own.
      const network = new MemoryChannelNetwork();
      const relay = network.open('jmz-shell');
      const heard: unknown[] = [];
      relay.addEventListener('message', event => heard.push(event.data));
      const shell = new WindowShell({ channel: network.open('jmz-shell'), origin: ORIGIN, openWindow: () => null });
      network.flush();
      relay.postMessage({ type: 'shell-ready' });
      network.flush();
      heard.length = 0;

      // Act.
      const result = await shell.play();
      network.flush();

      // Assert.
      expect([ shell.isRelayed, result, heard ])
        .toStrictEqual([ true, 'unavailable', [] ]);
    });
  });

  /*
   * A paste chosen from a menu has no clipboard event to carry the clipboard's text, so the page reads it. Under the
   * NW.js shell the page asks the shell, since NW.js leaves a page's own read waiting forever on a question it has
   * nowhere to ask. A read names the kind of clipboard it wants by its marker, and opens a reply channel of its own
   * under a random name before it asks: the answer is taken from there alone, never from the shell channel every
   * window hears, and the reply channel is closed once the read is over. A shell that never answers costs a moment,
   * never a hang. Without the shell, the page reads through the browser, and a refusal reads as nothing.
   */
  describe('readClipboard', () =>
  {
    /**
     * A page's shell the NW.js shell has answered.
     * @returns {ReturnType<typeof buildShell>} The shell, with the channel's traffic so far cleared.
     */
    const relayedShell = () =>
    {
      const built = buildShell();
      built.network.flush();
      built.relay.postMessage({ type: 'shell-ready' });
      built.network.flush();
      built.heard.length = 0;
      return built;
    };

    it('asks the NW.js shell for one kind of clipboard, naming a reply channel no other window knows', () =>
    {
      // Arrange.
      const { network, heard, shell } = relayedShell();

      // Act.
      shell.readClipboard('jmz-map-editor/events').catch(() => undefined);
      network.flush();

      // Assert.
      const [ request ] = heard as { type: string; marker: string; replyTo: string }[];
      expect([ heard.length, request.type, request.marker, /^jmz-clipboard-[0-9a-f-]{36}$/u.test(request.replyTo) ])
        .toStrictEqual([ 1, 'clipboard-read', 'jmz-map-editor/events', true ]);
    });

    it('takes the answer from its own reply channel, never from the shell channel, and closes the reply channel', async () =>
    {
      // Arrange.
      const { network, relay, heard, shell, replies } = relayedShell();
      const reading = shell.readClipboard('jmz-map-editor/events');
      network.flush();
      const [ request ] = heard as { replyTo: string }[];

      // Act: an answer said where every window hears it comes first; then the one on the reply channel.
      relay.postMessage({ type: 'clipboard-text', text: 'said to every window' });
      network.open(request.replyTo).postMessage({ type: 'clipboard-text', text: 'ours' });
      network.flush();
      const text = await reading;

      // Assert.
      expect([ text, replies.map(reply => [ reply.name, reply.closed ]) ])
        .toStrictEqual([ 'ours', [ [ request.replyTo, true ] ] ]);
    });

    it('reads nothing when the only answer is said on the shell channel', async () =>
    {
      // Arrange.
      vi.useFakeTimers();
      const { network, relay, shell } = relayedShell();
      const reading = shell.readClipboard('jmz-map-editor/events');
      network.flush();

      // Act.
      relay.postMessage({ type: 'clipboard-text', text: 'said to every window' });
      network.flush();
      await vi.advanceTimersByTimeAsync(2_000);
      const text = await reading;
      vi.useRealTimers();

      // Assert.
      expect(text)
        .toBeNull();
    });

    it('reads nothing when the NW.js shell does not answer in time, and closes the reply channel', async () =>
    {
      // Arrange.
      vi.useFakeTimers();
      const { shell, replies } = relayedShell();

      // Act.
      const reading = shell.readClipboard('jmz-map-editor/events');
      await vi.advanceTimersByTimeAsync(2_000);
      const text = await reading;
      vi.useRealTimers();

      // Assert.
      expect([ text, replies.map(reply => reply.closed) ])
        .toStrictEqual([ null, [ true ] ]);
    });

    it('reads nothing through the shell where it cannot open a reply channel', async () =>
    {
      // Arrange: a shell that answers, but no way to open a channel of the page's own.
      const network = new MemoryChannelNetwork();
      const relay = network.open('jmz-shell');
      const shell = new WindowShell({ channel: network.open('jmz-shell'), origin: ORIGIN, openWindow: () => null });
      relay.postMessage({ type: 'shell-ready' });
      network.flush();

      // Act.
      const text = await shell.readClipboard('jmz-map-editor/events');

      // Assert.
      expect([ shell.isRelayed, text ])
        .toStrictEqual([ true, null ]);
    });

    it('reads through the browser without the shell, and nothing when the browser refuses', async () =>
    {
      // Arrange.
      const reads = [ async () => 'from the browser', async () => Promise.reject(new Error('not allowed')) ];
      const shells = reads.map(readClipboardText => new WindowShell({ channel: null, origin: ORIGIN, openWindow: () => null, readClipboardText }));

      // Act.
      const texts = await Promise.all(shells.map(each => each.readClipboard('jmz-map-editor/events')));

      // Assert.
      expect(texts)
        .toStrictEqual([ 'from the browser', null ]);
    });

    it('reads nothing where the page has no way to read', async () =>
    {
      // Arrange: no shell, and no browser read.
      const shell = new WindowShell({ channel: null, origin: ORIGIN, openWindow: () => null });

      // Act.
      const text = await shell.readClipboard('jmz-map-editor/events');

      // Assert.
      expect(text)
        .toBeNull();
    });
  });
});
