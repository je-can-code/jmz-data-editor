import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  desktopEntry,
  foldersInUse,
  install,
  isSharedLibrary,
  missingLibraries,
  prunable,
  readPublishedBuild,
  Refusal,
  switchRefusal,
} from '../../../../scripts/bundle/install.ts';

/*
 * The installer runs by hand on a machine with nothing but Bun, from a share where nothing executes, and it replaces
 * the editor that machine opens from its app menu. What it decides before switching has to refuse rather than guess,
 * since a wrong guess is an editor that will not open, found on the day it was needed. versions.json has to name a
 * build whose version can name a folder and whose tarball sits beside it. Every library ldd could not find is named,
 * however ldd words it. The menu entry starts the editor by an absolute path, because the laptop's PATH lacks
 * ~/.local/bin, and with no terminal. And pruning only ever removes build folders other than the current and previous
 * ones and those something is running from, never a link, so neither the build in use, the one to go back to, nor one
 * still open from before is ever pulled out from under the person using it.
 *
 * Installing itself is run over SSH, where a session can drop at any moment, so every way it ends has to leave an
 * editor that opens. A refused build takes away exactly what its run made and nothing else. A build already current
 * changes nothing in the install folder, though its menu entry and link are written again. A newer build keeps the one
 * it replaces as previous. A run stopped between moving previous and moving current leaves both naming the old build,
 * still whole. And nothing is staged in the system's temporary folder, which is RAM there, since a run cut short never
 * cleans up after itself; it stages in the install folder, where the next install prunes what it left. Only one run
 * installs at a time, since two would prune each other's staging folders: a second refuses while the first holds the
 * lock, a lock whose run has ended is taken over, and a run lets the lock go however it ends.
 */

/**
 * A version as the bundle build writes one.
 */
const VERSION = '20261119.0100-abc1234';

/**
 * A SHA-256 as the bundle build writes one.
 */
const DIGEST = 'a'.repeat(64);

/**
 * Builds the tests publish and install, oldest first.
 */
const FIRST = '20261118.2200-aaa1111';
const SECOND = '20261119.0100-bbb2222';
const THIRD = '20261119.1400-ccc3333';

/**
 * A real program that ldd can read and that runs until it is stopped, standing in for NW.js in every build the tests
 * publish, so a test can run a build the way the editor runs from it.
 *
 * Every copy of it is started under the name sleep, whatever its file is called. Some systems ship sleep as one binary
 * serving every core command, which picks the command from the name it was started under: Ubuntu's Rust coreutils,
 * the default on GitHub's runners since Ubuntu 26.04. A copy started as nw finds no command called nw and quits at
 * once, so the build would never be running from anything. GNU's sleep ignores the name, so it sleeps either way.
 */
const SLEEP = '/bin/sleep';

/**
 * The launcher every published build carries. It says which build it belongs to, then starts that build's nw under
 * the name sleep (see {@link SLEEP}), so a test can tell which build the command line link starts. It is a bash
 * script, since naming the program it starts takes bash's exec -a.
 */
const FAKE_LAUNCHER = [
  '#!/bin/bash',
  'HERE="$(dirname "$(readlink -f "$0")")"',
  'echo "$HERE"',
  'exec -a sleep "$HERE/nwjs/nw" 0',
  '',
].join('\n');

/**
 * A stand-in for the laptop, inside a folder of the test's own: an empty home folder, and a builds folder like the
 * share's.
 */
type Laptop = {
  /**
   * The home folder installs go into.
   */
  readonly home: string;

  /**
   * The builds folder, holding what the desktop published.
   */
  readonly builds: string;

  /**
   * The install folder inside the home folder.
   */
  readonly root: string;

  /**
   * The lock a run holds while it installs, beside the install folder.
   */
  readonly lock: string;
};

/**
 * The folders made for the tests, removed after each.
 */
const folders: string[] = [];

/**
 * The programs the tests start, stopped after each.
 */
const programs: ChildProcess[] = [];

afterEach(() =>
{
  programs.splice(0)
    .forEach(program => program.kill('SIGKILL'));
  folders.splice(0)
    .forEach(folder => rmSync(folder, { recursive: true, force: true }));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/**
 * Makes a stand-in laptop with nothing installed and nothing published.
 * @returns {Laptop} The laptop.
 */
const laptop = (): Laptop =>
{
  const folder = mkdtempSync(join(tmpdir(), 'bundle-install-test-'));
  folders.push(folder);
  const home = join(folder, 'home');
  const builds = join(folder, 'builds');
  mkdirSync(home);
  mkdirSync(builds);
  return { home, builds, root: join(home, '.local', 'jmz-editor'), lock: join(home, '.local', 'jmz-editor.lock') };
};

/**
 * Hashes a file the way the bundle build does.
 * @param {string} path The file.
 * @returns {string} Its SHA-256, in lowercase hex.
 */
const sha256Of = (path: string): string =>
{
  return createHash('sha256')
    .update(readFileSync(path))
    .digest('hex');
};

/**
 * Publishes a small build to a laptop's builds folder the way the desktop does: its tarball, and versions.json naming
 * it, neither one executable, as the share mounts them. The build is laid out as a bundle is: the launcher, an API
 * that reports the build's version, NW.js with its lib folder, and the UI's icon.
 * @param {Laptop} machine The laptop.
 * @param {string} version The build's version.
 * @param {(build: string) => void} damage What to do to the build's folder before it is packed, for a build that should
 * be refused; nothing by default.
 */
const publishBuild = (machine: Laptop, version: string, damage: (build: string) => void = () => undefined): void =>
{
  const packing = mkdtempSync(join(tmpdir(), 'bundle-install-build-'));
  folders.push(packing);
  const build = join(packing, `jmz-editor-${version}`);
  mkdirSync(join(build, 'server'), { recursive: true });
  mkdirSync(join(build, 'nwjs', 'lib'), { recursive: true });
  mkdirSync(join(build, 'ui'));
  writeFileSync(join(build, 'jmz-editor'), FAKE_LAUNCHER);
  writeFileSync(join(build, 'server', 'jmz-api'), `#!/bin/sh\necho ${version}\n`);
  copyFileSync(SLEEP, join(build, 'nwjs', 'nw'));
  writeFileSync(join(build, 'ui', 'favicon.ico'), `the icon of ${version}`);
  [ 'jmz-editor', 'server/jmz-api', 'nwjs/nw' ].forEach(file => chmodSync(join(build, file), 0o755));
  damage(build);

  // the tarball keeps every mode; the share then takes every execute bit off the published files themselves.
  const file = `jmz-editor-linux-x64-${version}.tar.gz`;
  const tarball = join(machine.builds, file);
  spawnSync('tar', [ '-czf', tarball, '-C', packing, `jmz-editor-${version}` ]);
  const versions = join(machine.builds, 'versions.json');
  writeFileSync(versions, JSON.stringify({ 'linux-x64': { version, file, sha256: sha256Of(tarball) } }));
  [ tarball, versions ].forEach(path => chmodSync(path, 0o664));
};

/**
 * Starts a program and waits until it runs: from inside an installed build, the way the editor's NW.js, its API or a
 * playtest runs from the build that holds it, or from anywhere, standing in for another run of the installer.
 * @param {string} executable The program.
 * @returns {Promise<ChildProcess>} The running program, which the test's cleanup stops.
 */
const startFrom = async (executable: string): Promise<ChildProcess> =>
{
  // every program started here is a copy of sleep, started under that name so it sleeps wherever it lives.
  const program = spawn(executable, [ '600' ], { stdio: 'ignore', argv0: 'sleep' });
  programs.push(program);
  await once(program, 'spawn');
  return program;
};

/**
 * Finds the process id of a run that has ended, as the lock of a run cut short by a dropped SSH session holds one: a
 * program started and waited for, whose id no running process has any more.
 * @returns {number} The id.
 */
const endedRunId = (): number =>
{
  return spawnSync('/bin/true').pid;
};

/**
 * Starts the editor the way the menu entry does, through the command line link, and reports how it went.
 * @param {Laptop} machine The laptop.
 * @returns {[ number | null, string ]} The exit code, and what the launcher printed: the folder of the build it started.
 */
const startEditor = (machine: Laptop): [ number | null, string ] =>
{
  const started = spawnSync(join(machine.home, '.local', 'bin', 'jmz-editor'), { encoding: 'utf8' });
  return [ started.status, started.stdout ];
};

/**
 * Lists everything under a folder: each folder and file by its path and the inode it is, and each link by what it
 * names. Two listings taken around an install tell whether it changed anything there, a folder replaced by one of the
 * same name included.
 * @param {string} folder The folder.
 * @param {string} inside Where inside it to list from, empty for all of it.
 * @returns {string[]} One line per thing, in name order.
 */
const listing = (folder: string, inside = ''): string[] =>
{
  return readdirSync(join(folder, inside))
    .sort()
    .flatMap(name =>
    {
      const path = join(inside, name);
      const stats = lstatSync(join(folder, path));
      if (stats.isSymbolicLink())
      {
        return [ `${path} -> ${readlinkSync(join(folder, path))}` ];
      }

      return stats.isDirectory()
        ? [ `${path}/ #${stats.ino}`, ...listing(folder, path) ]
        : [ `${path} #${stats.ino}` ];
    });
};

/**
 * Runs something that is expected to be refused and hands back what the refusal said.
 * @param {() => unknown} attempt What to run.
 * @returns {string} The refusal's message, or a note that nothing was refused.
 */
const refusalFrom = (attempt: () => unknown): string =>
{
  try
  {
    attempt();
    return 'nothing was refused';
  }
  catch (error)
  {
    return error instanceof Refusal
      ? error.message
      : `not a refusal: ${String(error)}`;
  }
};

/**
 * Builds versions.json naming one Linux build, beside a Windows build the installer must leave alone.
 * @param {Record<string, unknown>} linux The Linux build's fields.
 * @returns {string} The file's text.
 */
const versionsNaming = (linux: Record<string, unknown>): string =>
{
  return JSON.stringify({
    'win-x64': { version: 'windows-build', file: 'jmz-editor-win-x64.zip', sha256: 'b'.repeat(64) },
    'linux-x64': linux,
  });
};

/**
 * Reads a versions.json that is expected to be refused and hands back what the refusal said.
 * @param {string} text The file's text.
 * @returns {string} The refusal's message, or a note that nothing was refused.
 */
const refusalOf = (text: string): string =>
{
  return refusalFrom(() => readPublishedBuild(text));
};

describe('install', () =>
{
  describe('readPublishedBuild', () =>
  {
    it('reads the build named for this machine, and no other', () =>
    {
      // Arrange
      const text = versionsNaming({ version: VERSION, file: 'jmz-editor-linux-x64.tar.gz', sha256: DIGEST });

      // Act
      const build = readPublishedBuild(text);

      // Assert
      expect(build)
        .toEqual({ version: VERSION, file: 'jmz-editor-linux-x64.tar.gz', sha256: DIGEST });
    });

    it('refuses a file that is not JSON', () =>
    {
      // Arrange
      const text = '{ "linux-x64": ';

      // Act
      const message = refusalOf(text);

      // Assert
      expect(message)
        .toBe('versions.json is not JSON.');
    });

    it('refuses a file naming builds for other machines only', () =>
    {
      // Arrange- only the Windows build, and a file whose top level is not an object at all.
      const windowsOnly = JSON.stringify({ 'win-x64': { version: 'windows-build', file: 'a.zip', sha256: DIGEST } });
      const notAnObject = JSON.stringify([ 'linux-x64' ]);

      // Act
      const messages = [ windowsOnly, notAnObject ].map(refusalOf);

      // Assert
      expect(messages)
        .toEqual([ 'versions.json names no build for linux-x64.', 'versions.json names no build for linux-x64.' ]);
    });

    it('refuses a version that cannot name a folder of its own', () =>
    {
      // Arrange- a path, a hidden name, each link's name, and a number. The second path starts with a plain name, so
      // where the first is also refused for starting with a dot, only refusing its slashes keeps it from climbing to
      // the home folder, which the installer would then remove as a build of that version.
      const versions = [ '../elsewhere', 'a/../../..', '.hidden', 'current', 'previous', 20261119 ];

      // Act
      const messages = versions.map(version => refusalOf(versionsNaming({ version, file: 'a.gz', sha256: DIGEST })));

      // Assert
      expect(messages)
        .toEqual([
          'versions.json names a version no folder can be named after: "../elsewhere".',
          'versions.json names a version no folder can be named after: "a/../../..".',
          'versions.json names a version no folder can be named after: ".hidden".',
          'versions.json names a version no folder can be named after: "current".',
          'versions.json names a version no folder can be named after: "previous".',
          'versions.json names a version no folder can be named after: 20261119.',
        ]);
    });

    it('refuses a tarball named by anything but a file beside versions.json', () =>
    {
      // Arrange- two paths out of the builds folder, and no name at all. The second path starts with a plain name, so
      // only refusing its slash keeps it in the builds folder.
      const files = [ '../jmz-editor.tar.gz', 'x/../y.tar.gz', undefined ];

      // Act
      const messages = files.map(file => refusalOf(versionsNaming({ version: VERSION, file, sha256: DIGEST })));

      // Assert
      expect(messages)
        .toEqual([
          'versions.json names a tarball that is not a file beside it: "../jmz-editor.tar.gz".',
          'versions.json names a tarball that is not a file beside it: "x/../y.tar.gz".',
          'versions.json names a tarball that is not a file beside it: undefined.',
        ]);
    });

    it('refuses a digest that is not a SHA-256 as the bundle build writes one', () =>
    {
      // Arrange- one character short, and in capitals.
      const digests = [ 'a'.repeat(63), 'A'.repeat(64) ];

      // Act
      const messages = digests.map(sha256 => refusalOf(versionsNaming({ version: VERSION, file: 'a.tar.gz', sha256 })));

      // Assert
      expect(messages)
        .toEqual([
          `versions.json gives a SHA-256 that is not one: "${'a'.repeat(63)}".`,
          `versions.json gives a SHA-256 that is not one: "${'A'.repeat(64)}".`,
        ]);
    });
  });

  describe('missingLibraries', () =>
  {
    it('names every library ldd could not find, whichever way it words it', () =>
    {
      // Arrange- one library found, one missing outright, and one too old for the build.
      const report = [
        '\tlinux-vdso.so.1 (0x00007ffd5b9f2000)',
        '\tlibnw.so => /home/je/.local/jmz-editor/v2/nwjs/lib/libnw.so (0x00007f509a000000)',
        '\tlibjmz-gone.so.1 => not found',
        '\t/lib/x86_64-linux-gnu/libc.so.6: version `GLIBC_2.45\' not found (required by nwjs/nw)',
        '',
      ].join('\n');

      // Act
      const missing = missingLibraries(report);

      // Assert
      expect(missing)
        .toEqual([
          'libjmz-gone.so.1 => not found',
          '/lib/x86_64-linux-gnu/libc.so.6: version `GLIBC_2.45\' not found (required by nwjs/nw)',
        ]);
    });

    it('finds nothing missing when everything was found', () =>
    {
      // Arrange
      const report = '\tlibnw.so => /opt/nwjs/lib/libnw.so (0x00007f509a000000)\n\tlibc.so.6 => /lib/libc.so.6 (0x1)\n';

      // Act
      const missing = missingLibraries(report);

      // Assert
      expect(missing)
        .toEqual([]);
    });
  });

  describe('isSharedLibrary', () =>
  {
    it('looks over every shared library beside NW.js, versioned names included, and nothing else', () =>
    {
      // Arrange- names from a real NW.js lib folder, and a backup that only looks like a library.
      const names = [ 'libnw.so', 'libvulkan.so.1', 'libfoo.so.1.2', 'vk_swiftshader_icd.json', 'libnw.so.bak' ];

      // Act
      const looked = names.map(isSharedLibrary);

      // Assert
      expect(looked)
        .toEqual([ true, true, true, false, false ]);
    });
  });

  describe('desktopEntry', () =>
  {
    it('starts the editor by the absolute path of its link, with no terminal, and shows the build\'s icon', () =>
    {
      // Arrange
      const launcher = '/home/je/.local/bin/jmz-editor';
      const icon = '/home/je/.local/jmz-editor/current/ui/favicon.ico';

      // Act
      const entry = desktopEntry(launcher, icon);

      // Assert
      expect(entry.split('\n'))
        .toEqual([
          '[Desktop Entry]',
          'Type=Application',
          'Name=JMZ Editor',
          'Comment=Edit and playtest an RPG Maker MZ project',
          'Exec=/home/je/.local/bin/jmz-editor',
          'Icon=/home/je/.local/jmz-editor/current/ui/favicon.ico',
          'Terminal=false',
          'Categories=Development;',
          '',
        ]);
    });

    it('quotes and escapes a path the menu would otherwise split or read as something else', () =>
    {
      // Arrange- a space, a dollar sign, a backslash and a percent sign in one home folder.
      const launcher = '/home/j e/$x\\y%/.local/bin/jmz-editor';

      // Act
      const entry = desktopEntry(launcher, '/icon.ico');

      // Assert
      expect(entry.split('\n')[4])
        .toBe('Exec="/home/j e/\\\\$x\\\\\\\\y%%/.local/bin/jmz-editor"');
    });
  });

  describe('foldersInUse', () =>
  {
    it('names each folder something runs from by its whole name, never one whose name only starts the same', () =>
    {
      // Arrange- a build beside its dirty twin, whose name the clean one's begins, a staging folder, a link, and
      // programs running from the twin, from the staging folder, from outside, and from a folder beside the install
      // folder whose name the install folder's begins.
      const root = '/home/je/.local/jmz-editor';
      const entries = [
        { name: 'current', isFolder: false },
        { name: '20261119.0100-abc1234', isFolder: true },
        { name: '20261119.0100-abc1234-dirty', isFolder: true },
        { name: '.incoming-x1y2z3', isFolder: true },
        { name: '20261118.2300-bbb', isFolder: true },
      ];
      const executables = [
        '/home/je/.local/jmz-editor/20261119.0100-abc1234-dirty/nwjs/nw',
        '/home/je/.local/jmz-editor/.incoming-x1y2z3/jmz-editor-20261119.0100-ccc/server/jmz-api',
        '/usr/bin/bash',
        '/home/je/.local/jmz-editor-old/20261118.2300-bbb/nwjs/nw',
      ];

      // Act
      const inUse = foldersInUse(root, entries, executables);

      // Assert
      expect(inUse)
        .toEqual([ '20261119.0100-abc1234-dirty', '.incoming-x1y2z3' ]);
    });
  });

  describe('switchRefusal', () =>
  {
    it('refuses whenever /proc could not be listed, since nothing then shows which builds are running', () =>
    {
      // Arrange- /proc not listed, so no program is known to run from any folder, the version's own included.
      const running = { readable: false, executables: [] };

      // Act
      const refusal = switchRefusal(running, [], VERSION, `/home/je/.local/jmz-editor/${VERSION}`);

      // Assert
      expect(refusal)
        .toBe('/proc could not be listed, so this cannot tell which builds are running, and it removes or replaces none'
          + ' without knowing. Check that /proc is mounted, then run this again.');
    });

    it('refuses a build whose version is running from the folder it would take', () =>
    {
      // Arrange- the version itself in use, as a rollback started through previous is, beside an older build in use.
      const destination = `/home/je/.local/jmz-editor/${VERSION}`;
      const running = { readable: true, executables: [ `${destination}/nwjs/nw` ] };

      // Act
      const refusal = switchRefusal(running, [ '20261118.2200-aaa', VERSION ], VERSION, destination);

      // Assert
      expect(refusal)
        .toBe('jmz-editor 20261119.0100-abc1234 is running from /home/je/.local/jmz-editor/20261119.0100-abc1234.'
          + ' Close it, then run this again.');
    });

    it('lets a build through when /proc was listed and nothing runs from the folder it would take', () =>
    {
      // Arrange- another build in use, whose name the version's begins.
      const running = { readable: true, executables: [ `/home/je/.local/jmz-editor/${VERSION}-dirty/nwjs/nw` ] };

      // Act
      const refusal = switchRefusal(running, [ `${VERSION}-dirty` ], VERSION, `/home/je/.local/jmz-editor/${VERSION}`);

      // Assert
      expect(refusal)
        .toBe('');
    });
  });

  describe('prunable', () =>
  {
    it('removes every build folder but the current and previous, and what a run that stopped part-way left', () =>
    {
      // Arrange- both links, three builds, a half-unpacked build, and a link left mid-switch, with nothing running.
      const entries = [
        { name: 'current', isFolder: false },
        { name: 'previous', isFolder: false },
        { name: '20261119.0100-ccc', isFolder: true },
        { name: '20261118.2300-bbb', isFolder: true },
        { name: '20261118.2200-aaa', isFolder: true },
        { name: '.incoming-x1y2z3', isFolder: true },
        { name: 'current.next', isFolder: false },
      ];

      // Act
      const removed = prunable(entries, [ '20261119.0100-ccc', '20261118.2300-bbb' ], []);

      // Assert
      expect(removed)
        .toEqual([ '20261118.2200-aaa', '.incoming-x1y2z3' ]);
    });

    it('keeps every folder something runs from, and still removes the one beside it that nothing does', () =>
    {
      // Arrange- the current and previous builds, an older one a rollback still runs from, and one older still.
      const entries = [
        { name: 'current', isFolder: false },
        { name: 'previous', isFolder: false },
        { name: '20261119.0100-ccc', isFolder: true },
        { name: '20261118.2300-bbb', isFolder: true },
        { name: '20261118.2200-aaa', isFolder: true },
        { name: '20261118.2100-zzz', isFolder: true },
      ];

      // Act
      const removed = prunable(entries, [ '20261119.0100-ccc', '20261118.2300-bbb' ], [ '20261118.2200-aaa' ]);

      // Assert
      expect(removed)
        .toEqual([ '20261118.2100-zzz' ]);
    });

    it('keeps the only build there is after a first install', () =>
    {
      // Arrange
      const entries = [ { name: 'current', isFolder: false }, { name: '20261119.0100-ccc', isFolder: true } ];

      // Act
      const removed = prunable(entries, [ '20261119.0100-ccc' ], []);

      // Assert
      expect(removed)
        .toEqual([]);
    });
  });

  describe('install', () =>
  {
    beforeEach(() =>
    {
      // the installer says what it did on the console; these tests read what it did from the folders instead.
      vi.spyOn(console, 'log')
        .mockImplementation(() => undefined);
    });

    it('installs a first build as current, with a link and a menu entry that start it, and nothing left over', () =>
    {
      // Arrange- an empty home folder, and a build published.
      const machine = laptop();
      publishBuild(machine, FIRST);
      const binLink = join(machine.home, '.local', 'bin', 'jmz-editor');
      const desktopFile = join(machine.home, '.local', 'share', 'applications', 'jmz-editor.desktop');

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect([
        readdirSync(machine.root)
          .sort(),
        readlinkSync(join(machine.root, 'current')),
        readlinkSync(binLink),
        readFileSync(desktopFile, 'utf8')
          .split('\n'),
        startEditor(machine),
      ])
        .toEqual([
          [ FIRST, 'current' ],
          FIRST,
          join(machine.root, 'current', 'jmz-editor'),
          [
            '[Desktop Entry]',
            'Type=Application',
            'Name=JMZ Editor',
            'Comment=Edit and playtest an RPG Maker MZ project',
            `Exec=${binLink}`,
            `Icon=${join(machine.root, 'current', 'ui', 'favicon.ico')}`,
            'Terminal=false',
            'Categories=Development;',
            '',
          ],
          [ 0, `${join(realpathSync(machine.root), FIRST)}\n` ],
        ]);
    });

    it('changes nothing in the install folder when the build is already the current one', () =>
    {
      // Arrange- a build installed, and nothing new published.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      const before = listing(machine.root);
      vi.mocked(console.log)
        .mockClear();

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect([ listing(machine.root), vi.mocked(console.log).mock.calls ])
        .toEqual([ before, [ [ `jmz-editor ${FIRST} is already installed.` ] ] ]);
    });

    it('keeps the build a newer one replaces as previous, and removes the one before it', () =>
    {
      // Arrange- two builds installed in turn, and a third published.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND);
      install(machine.builds, machine.home);
      publishBuild(machine, THIRD);
      vi.mocked(console.log)
        .mockClear();

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect([
        readdirSync(machine.root)
          .sort(),
        readlinkSync(join(machine.root, 'current')),
        readlinkSync(join(machine.root, 'previous')),
        vi.mocked(console.log).mock.calls,
      ])
        .toEqual([
          [ SECOND, THIRD, 'current', 'previous' ],
          THIRD,
          SECOND,
          [
            [ `Copying jmz-editor ${THIRD} and trying it. This can take a minute.` ],
            [ `Installed jmz-editor ${THIRD}.` ],
            [ `Kept ${SECOND} as the previous build.` ],
            [ `Removed ${FIRST}.` ],
            [ `Start it from the app menu, or with ${join(machine.home, '.local', 'bin', 'jmz-editor')}.` ],
          ],
        ]);
    });

    it('refuses while another run holds the lock, naming it, and changes nothing', async () =>
    {
      // Arrange- a build installed, a newer one published, and the lock held by a run still going, as a second SSH
      // session's run would hold it.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND);
      const otherRun = await startFrom(SLEEP);
      writeFileSync(machine.lock, `${otherRun.pid}\n`);
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([
          `Another install is already running, as process ${otherRun.pid}. Let it finish, then run this again.`,
          before,
        ]);
    });

    it('takes over a lock its run left when it ended, and lets it go once installed', () =>
    {
      // Arrange- a build published, and the lock a run cut short left behind.
      const machine = laptop();
      publishBuild(machine, FIRST);
      mkdirSync(join(machine.home, '.local'));
      writeFileSync(machine.lock, `${endedRunId()}\n`);

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect([ readlinkSync(join(machine.root, 'current')), existsSync(machine.lock) ])
        .toEqual([ FIRST, false ]);
    });

    it('lets the lock go when a build is refused, and changes nothing else', () =>
    {
      // Arrange- a build installed, a newer one whose launcher cannot be run, and the lock a run cut short left behind.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND, build => chmodSync(join(build, 'jmz-editor'), 0o644));
      const before = listing(machine.home);
      writeFileSync(machine.lock, `${endedRunId()}\n`);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert- the home folder is as it was before that lock was left.
      expect([ message, listing(machine.home) ])
        .toEqual([ 'The build\'s jmz-editor launcher is not executable.', before ]);
    });

    it('leaves an empty home folder empty when the first build into it is refused', () =>
    {
      // Arrange- nothing in the home folder at all, not even the folder the lock and the install folder go in, and a
      // build whose API reports another version than the one published.
      const machine = laptop();
      publishBuild(machine, FIRST, build => writeFileSync(join(build, 'server', 'jmz-api'), '#!/bin/sh\necho 0.0.1\n'));

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([ `server/jmz-api reports version 0.0.1, but versions.json names ${FIRST}.`, [] ]);
    });

    it('keeps a build the editor is still running from when two newer builds have been installed since', async () =>
    {
      // Arrange- the editor started on the first build, then two newer builds installed while it stays open.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      const editor = await startFrom(join(machine.root, 'current', 'nwjs', 'nw'));
      publishBuild(machine, SECOND);
      install(machine.builds, machine.home);
      publishBuild(machine, THIRD);

      // Act
      install(machine.builds, machine.home);

      // Assert- the running editor's own file is still there, rather than deleted from under it.
      expect([
        readdirSync(machine.root)
          .sort(),
        readlinkSync(join(machine.root, 'current')),
        readlinkSync(join(machine.root, 'previous')),
        readlinkSync(`/proc/${editor.pid}/exe`),
      ])
        .toEqual([
          [ FIRST, SECOND, THIRD, 'current', 'previous' ],
          THIRD,
          SECOND,
          join(realpathSync(machine.root), FIRST, 'nwjs', 'nw'),
        ]);
    });

    it('keeps a build the editor is still running from when the home folder is reached through a link', async () =>
    {
      // Arrange- a home folder reached through a link, the editor started on the first build through it, and two newer
      // builds installed through it while the editor stays open. A running program is named by its real path, which
      // never passes through the link.
      const machine = laptop();
      const linkedHome = join(machine.home, '..', 'linked-home');
      symlinkSync(machine.home, linkedHome);
      publishBuild(machine, FIRST);
      install(machine.builds, linkedHome);
      const editor = await startFrom(join(linkedHome, '.local', 'jmz-editor', 'current', 'nwjs', 'nw'));
      publishBuild(machine, SECOND);
      install(machine.builds, linkedHome);
      publishBuild(machine, THIRD);

      // Act
      install(machine.builds, linkedHome);

      // Assert- the running editor's own file is still there, rather than deleted from under it.
      expect([
        readdirSync(machine.root)
          .sort(),
        readlinkSync(`/proc/${editor.pid}/exe`),
      ])
        .toEqual([
          [ FIRST, SECOND, THIRD, 'current', 'previous' ],
          join(realpathSync(machine.root), FIRST, 'nwjs', 'nw'),
        ]);
    });

    it('leaves the old build starting from the menu when a run stops between switching previous and current', () =>
    {
      // Arrange- a build installed, a newer one published, and a folder where current's next link is made, so the
      // run stops right after previous has moved, as a run cut short between the two switches does.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND);
      mkdirSync(join(machine.root, 'current.next', 'in-the-way'), { recursive: true });

      // Act
      const outcome = refusalFrom(() => install(machine.builds, machine.home));

      // Assert- both links name the old build, which still starts.
      expect([
        outcome.startsWith('not a refusal'),
        readlinkSync(join(machine.root, 'current')),
        readlinkSync(join(machine.root, 'previous')),
        startEditor(machine),
      ])
        .toEqual([ true, FIRST, FIRST, [ 0, `${join(realpathSync(machine.root), FIRST)}\n` ] ]);
    });

    it('takes away the install folder it made for a first build that is refused, and nothing that was there', () =>
    {
      // Arrange- a home folder holding another app's menu entry but no install folder yet, and a build whose API
      // reports another version than the one published.
      const machine = laptop();
      const otherApp = join(machine.home, '.local', 'share', 'applications', 'other-app.desktop');
      mkdirSync(join(otherApp, '..'), { recursive: true });
      writeFileSync(otherApp, '[Desktop Entry]\nName=Other App\n');
      publishBuild(machine, FIRST, build => writeFileSync(join(build, 'server', 'jmz-api'), '#!/bin/sh\necho 0.0.1\n'));
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([ `server/jmz-api reports version 0.0.1, but versions.json names ${FIRST}.`, before ]);
    });

    it('refuses to replace a build of its own version while something runs from it, and changes nothing', async () =>
    {
      // Arrange- the first build kept as previous behind the second, started through previous as a rollback is, and
      // then published again.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND);
      install(machine.builds, machine.home);
      const editor = await startFrom(join(machine.root, 'previous', 'nwjs', 'nw'));
      publishBuild(machine, FIRST);
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert- the running editor's own file is still there, rather than deleted from under it.
      expect([ message, listing(machine.home), readlinkSync(`/proc/${editor.pid}/exe`) ])
        .toEqual([
          `jmz-editor ${FIRST} is running from ${join(machine.root, FIRST)}. Close it, then run this again.`,
          before,
          join(realpathSync(machine.root), FIRST, 'nwjs', 'nw'),
        ]);
    });

    it('puts back the menu entry and the command line link when the build is already the current one', () =>
    {
      // Arrange- an installed build whose menu entry and link are gone, as a run cut short after switching leaves it.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      const binLink = join(machine.home, '.local', 'bin', 'jmz-editor');
      const desktopFile = join(machine.home, '.local', 'share', 'applications', 'jmz-editor.desktop');
      rmSync(binLink);
      rmSync(desktopFile);
      vi.mocked(console.log)
        .mockClear();

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect([ vi.mocked(console.log).mock.calls, readlinkSync(binLink), readFileSync(desktopFile, 'utf8').split('\n') ])
        .toEqual([
          [ [ `jmz-editor ${FIRST} is already installed.` ] ],
          join(machine.root, 'current', 'jmz-editor'),
          [
            '[Desktop Entry]',
            'Type=Application',
            'Name=JMZ Editor',
            'Comment=Edit and playtest an RPG Maker MZ project',
            `Exec=${binLink}`,
            `Icon=${join(machine.root, 'current', 'ui', 'favicon.ico')}`,
            'Terminal=false',
            'Categories=Development;',
            '',
          ],
        ]);
    });

    it('refuses a build whose launcher has lost its execute bit, and changes nothing', () =>
    {
      // Arrange- a build installed, then a newer one packed with its launcher no longer executable.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND, build => chmodSync(join(build, 'jmz-editor'), 0o644));
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([ 'The build\'s jmz-editor launcher is not executable.', before ]);
    });

    it('refuses a build whose NW.js has lost its execute bit, and changes nothing', () =>
    {
      // Arrange- a build installed, then a newer one packed with its NW.js no longer executable, which ldd still reads.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND, build => chmodSync(join(build, 'nwjs', 'nw'), 0o644));
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([ 'The build\'s nwjs/nw is not executable.', before ]);
    });

    it('refuses a build with no NW.js as the build\'s fault, not the machine\'s, and changes nothing', () =>
    {
      // Arrange- a build installed, then a newer one packed without its NW.js.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      publishBuild(machine, SECOND, build => rmSync(join(build, 'nwjs', 'nw')));
      const before = listing(machine.home);

      // Act
      const message = refusalFrom(() => install(machine.builds, machine.home));

      // Assert
      expect([ message, listing(machine.home) ])
        .toEqual([ 'The build has no nwjs/nw.', before ]);
    });

    it('stages nothing in the system\'s temporary folder, where a run cut short would leave its tarball in RAM', () =>
    {
      // Arrange- a TMPDIR that is not there, so anything staged in it would stop the install.
      const machine = laptop();
      publishBuild(machine, FIRST);
      vi.stubEnv('TMPDIR', join(machine.builds, 'not-there'));

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect(readlinkSync(join(machine.root, 'current')))
        .toBe(FIRST);
    });

    it('removes the staging folder a run cut short left, tarball copy and all, at the next install', () =>
    {
      // Arrange- a staging folder holding a tarball copy and a half-unpacked build, as Ctrl-C or a dropped SSH session
      // leaves one, beside an installed build.
      const machine = laptop();
      publishBuild(machine, FIRST);
      install(machine.builds, machine.home);
      const leftover = join(machine.root, '.incoming-cutoff');
      mkdirSync(join(leftover, 'unpacked', `jmz-editor-${SECOND}`), { recursive: true });
      writeFileSync(join(leftover, `jmz-editor-linux-x64-${SECOND}.tar.gz`), 'the first half of a tarball');
      publishBuild(machine, SECOND);

      // Act
      install(machine.builds, machine.home);

      // Assert
      expect(readdirSync(machine.root)
        .sort())
        .toEqual([ FIRST, SECOND, 'current', 'previous' ]);
    });
  });
});
