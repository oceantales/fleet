import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseManifestFile, serializeManifest } from '../src/commands/add.js';
import { FleetConfigError, loadFleetConfig } from '../src/lib/config.js';
import { cleanupTempPaths, createTempDir, pathExists } from './helpers/test-helpers.js';

const execFileAsync = promisify(execFile);
const CLI = fileURLToPath(new URL('../bin/fleet.js', import.meta.url));

afterEach(cleanupTempPaths);

/** Run the CLI and return its result, also when it exits non-zero. */
async function fleet(cwd, ...args) {
  try {
    return { code: 0, ...(await execFileAsync(process.execPath, [CLI, ...args], { cwd })) };
  } catch (error) {
    return { code: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

/**
 * Create a fleet with a crew skill, the given vessels, and a hook script that
 * appends its cwd, arguments, and whether the last vessel was mustered to runs.log.
 */
async function setupFleet({ hook, vessels = ['api', 'web'], checkedOut = vessels, head = '' } = {}) {
  const root = await realpath(await createTempDir('fleet-hooks-'));
  await mkdir(path.join(root, 'crew', 'skills', 'review'), { recursive: true });
  await writeFile(path.join(root, 'crew', 'skills', 'review', 'SKILL.md'), '# review\n');
  const lastSkill = path.join(root, vessels.at(-1), '.claude', 'skills', 'review');
  await writeFile(
    path.join(root, 'hook.mjs'),
    `import { appendFileSync, existsSync } from 'node:fs';
appendFileSync(${JSON.stringify(path.join(root, 'runs.log'))}, JSON.stringify({
  cwd: process.cwd(), args: process.argv.slice(2), distributed: existsSync(${JSON.stringify(lastSkill)}),
}) + '\\n');
`,
  );

  const entries = [];
  for (const name of vessels) {
    const origin = path.join(root, 'origins', name);
    await mkdir(origin, { recursive: true });
    const git = (...args) => execFileAsync('git', args, { cwd: origin });
    await git('init', '-q', '-b', 'main');
    await git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init');
    if (checkedOut.includes(name)) {
      await execFileAsync('git', ['clone', '-q', origin, path.join(root, name)]);
    }
    entries.push(`  - name: ${name}\n    remote: ${origin}\n`);
  }

  const hooks = hook === undefined ? '' : `  hooks:\n    post_muster: ${hook}\n`;
  await writeFile(
    path.join(root, '.fleet.yml'),
    `${head}crew:\n  assistants:\n    - claude\n  skills: crew/skills/\n${hooks}vessels:\n${entries.join('')}`,
  );
  return {
    root,
    skill: (name) => path.join(root, name, '.claude', 'skills', 'review'),
    runs: async () =>
      (await pathExists(path.join(root, 'runs.log')))
        ? (await readFile(path.join(root, 'runs.log'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l))
        : [],
  };
}

async function loadCrew(crewYaml, vesselYaml = '') {
  const cwd = await createTempDir('fleet-hooks-config-');
  await writeFile(
    path.join(cwd, '.fleet.yml'),
    `${crewYaml}vessels:\n  - name: app\n    remote: git@example.com:app.git\n${vesselYaml}`,
  );
  return loadFleetConfig({ cwd });
}

test('accepts a string or an array as post_muster', async () => {
  const asString = await loadCrew('crew:\n  hooks:\n    post_muster: bin/x --flag\n');
  assert.equal(asString.postMuster.command, 'bin/x --flag');
  const asArray = await loadCrew('crew:\n  hooks:\n    post_muster: [bin/x, --flag]\n');
  assert.deepEqual(asArray.postMuster.command, ['bin/x', '--flag']);
  const none = await loadCrew('');
  assert.equal(none.postMuster.command, null);
});

test('rejects invalid post_muster values', async () => {
  for (const value of ['""', '[]', '{a: b}', '[bin/x, ""]', 'true']) {
    await assert.rejects(
      loadCrew(`crew:\n  hooks:\n    post_muster: ${value}\n`),
      (error) => error instanceof FleetConfigError && /crew\.hooks\.post_muster/.test(error.message),
      value,
    );
  }
});

test('rejects unknown hooks and vessel-level hooks', async () => {
  await assert.rejects(
    loadCrew('crew:\n  hooks:\n    pre_muster: bin/x\n'),
    /unknown key "pre_muster".*Allowed: post_muster/,
  );
  await assert.rejects(
    loadCrew('', '    crew:\n      hooks:\n        post_muster: bin/x\n'),
    /Vessel "app".*crew\.hooks/,
  );
});

test('rewriting a manifest keeps crew.hooks', () => {
  for (const value of ['bin/x --flag', '[bin/x, --flag]']) {
    const parsed = parseManifestFile(`crew:\n  hooks:\n    post_muster: ${value}\nvessels: []\n`, 'm');
    assert.deepEqual(parseManifestFile(serializeManifest(parsed), 'm').crew.hooks, parsed.crew.hooks);
  }
});

test('muster runs the hook once, after distribution, in the manifest directory', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs a' });
  const result = await fleet(path.join(root, 'web'), 'crew', 'muster');
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await runs(), [{ cwd: root, args: ['a'], distributed: true }]);
});

test('a string runs in a shell, an array does not', async () => {
  const shell = await setupFleet({ hook: 'node hook.mjs one && node hook.mjs two' });
  await fleet(shell.root, 'muster');
  assert.deepEqual((await shell.runs()).map((r) => r.args), [['one'], ['two']]);

  const direct = await setupFleet({ hook: '[node, hook.mjs, $HOME, "a b"]' });
  await fleet(direct.root, 'muster');
  assert.deepEqual((await direct.runs()).map((r) => r.args), [['$HOME', 'a b']]);
});

test('a scoped muster runs the hook once', async () => {
  const { root, runs, skill } = await setupFleet({ hook: 'node hook.mjs' });
  const result = await fleet(root, 'muster', 'api');
  assert.equal(result.code, 0, result.stderr);
  assert.equal(await pathExists(skill('api')), true);
  assert.equal(await pathExists(skill('web')), false);
  assert.equal((await runs()).length, 1);
});

test('checkout --muster runs the hook once, and not when nothing was mustered', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs', checkedOut: [] });
  assert.equal((await fleet(root, 'checkout', '--muster')).code, 0);
  assert.deepEqual((await runs()).map((r) => r.distributed), [true]);

  await fleet(root, 'checkout', '--muster');
  assert.equal((await runs()).length, 1);
});

test('checkout without --muster does not run the hook', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs', checkedOut: [] });
  const result = await fleet(root, 'checkout');
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /\[done\] web: cloned successfully/);
  assert.deepEqual(await runs(), []);
});

test('acquire --checkout --muster runs the hook once', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs' });
  const origin = path.join(root, 'origins', 'extra');
  await execFileAsync('git', ['clone', '-q', '--bare', path.join(root, 'origins', 'api'), origin]);
  const result = await fleet(root, 'acquire', `file://${origin}`, 'extra', '--name', 'extra', '--checkout', '--muster', '--yes');
  assert.equal(result.code, 0, result.stderr);
  assert.equal((await runs()).length, 1, result.stdout);
});

test('--dry-run shows the hook without running it', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs' });
  const result = await fleet(root, 'muster', '--dry-run');
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /\[dry-run\] hook post_muster: node hook\.mjs/);
  assert.deepEqual(await runs(), []);
});

test('a failing hook is reported and keeps the distribution', async () => {
  const { root, skill } = await setupFleet({ hook: '[node, -e, "process.exit(3)"]' });
  const result = await fleet(root, 'muster');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /post_muster failed: exited with code 3/);
  assert.match(result.stdout, /\[muster\] created=/);
  assert.equal(await pathExists(skill('web')), true);
});

test('a failing hook makes checkout --muster exit non-zero', async () => {
  const { root, skill } = await setupFleet({ hook: 'exit 3', checkedOut: [] });
  const result = await fleet(root, 'checkout', '--muster');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /post_muster failed: exited with code 3/);
  assert.equal(await pathExists(skill('web')), true);
});

test('a vessel that fails to muster during checkout is reported as such and not counted', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs', vessels: ['web'], checkedOut: [] });
  // A file where muster needs the .claude directory makes it fail after the clone.
  const origin = path.join(root, 'origins', 'web');
  await writeFile(path.join(origin, '.claude'), 'not a directory\n');
  const git = (...args) => execFileAsync('git', args, { cwd: origin });
  await git('add', '.claude');
  await git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'block .claude');

  const result = await fleet(root, 'checkout', '--muster');
  assert.match(result.stderr, /\[error\] web: failed to muster/);
  assert.doesNotMatch(result.stderr, /failed to clone/);
  assert.deepEqual(await runs(), []);
});

test('a hook that cannot be started or is killed is a failure', async () => {
  const missing = await setupFleet({ hook: '[./no-such-command]' });
  const missingResult = await fleet(missing.root, 'muster');
  assert.equal(missingResult.code, 1);
  assert.match(missingResult.stderr, /post_muster failed: .*ENOENT/);

  const killed = await setupFleet({ hook: '[node, -e, "process.kill(process.pid, 9)"]' });
  const killedResult = await fleet(killed.root, 'muster');
  assert.equal(killedResult.code, 1);
  assert.match(killedResult.stderr, /post_muster failed: terminated by signal SIGKILL/);
});

test('the hook does not run when the scope is invalid', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs' });
  const result = await fleet(root, 'muster', 'no-such-vessel');
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /no-such-vessel/);
  assert.deepEqual(await runs(), []);
});

test('the hook does not run when distribution fails', async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs' });
  await writeFile(path.join(root, 'web', '.claude'), 'not a directory\n');
  const result = await fleet(root, 'muster');
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /ENOTDIR/);
  assert.deepEqual(await runs(), []);
});

test("an included manifest's hook is skipped and reported, and never replaces the root's", async () => {
  for (const [hook, expected] of [[undefined, []], ['node hook.mjs root', [['root']]]]) {
    const { root, runs } = await setupFleet({ hook, head: 'includes:\n  - partner/.fleet.yml\n' });
    const partner = path.join(root, 'partner', '.fleet.yml');
    await mkdir(path.dirname(partner));
    await writeFile(partner, `crew:\n  hooks:\n    post_muster: node ${root}/hook.mjs partner\nvessels: []\n`);

    for (const args of [['muster', '--dry-run'], ['muster']]) {
      const result = await fleet(root, ...args);
      assert.equal(result.code, 0, result.stderr);
      assert.ok(result.stdout.includes(`skipped post_muster of included manifest ${partner}`), result.stdout);
    }
    assert.deepEqual((await runs()).map((r) => r.args), expected);
  }
});

test("an included manifest's hooks are not validated, since they never run", async () => {
  const { root, runs } = await setupFleet({ hook: 'node hook.mjs root', head: 'includes:\n  - partner/.fleet.yml\n' });
  const partner = path.join(root, 'partner', '.fleet.yml');
  await mkdir(path.dirname(partner));
  await writeFile(partner, 'crew:\n  hooks:\n    post_checkout: bin/x\n    post_muster: 42\nvessels: []\n');

  const result = await fleet(root, 'muster');
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.stdout.includes(`skipped post_muster of included manifest ${partner}`), result.stdout);
  assert.deepEqual((await runs()).map((r) => r.args), [['root']]);
});
