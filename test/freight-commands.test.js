import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { freightDone, freightLoad, freightShow, freightUnload, freightStatus } from '../src/commands/freight.js';

function collector() {
  const lines = [];
  return {
    output: {
      log: (line) => lines.push(String(line)),
      error: (line) => lines.push(`ERR:${line}`),
    },
    lines,
  };
}

async function setupVessel(name) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'fleet-freight-cmd-'));
  const dir = path.join(root, name);
  await mkdir(dir, { recursive: true });
  return { vessel: { name, target: dir }, dir };
}

function promptStub(selectedValue) {
  return async () => ({
    AutoComplete: class {
      constructor(options) {
        this.options = options;
      }
      async run() {
        if (selectedValue !== undefined) return selectedValue;
        return this.options.choices[0].value;
      }
    },
    Select: class {
      constructor(options) {
        this.options = options;
      }
      async run() {
        return this.options.choices[0].value;
      }
    },
    Confirm: class {
      constructor(options) {
        this.options = options;
      }
      async run() {
        return true;
      }
    },
  });
}

test('freight:load creates FREIGHT.md and appends task with auto-detected vessel', async () => {
  process.env.NO_COLOR = '1';
  const { vessel, dir } = await setupVessel('ocean-app');
  const { lines, output } = collector();

  await freightLoad({
    vessels: [vessel],
    vesselArg: null,
    taskText: 'Hoist mainsail',
    cwd: dir,
    output,
  });

  const content = await readFile(path.join(dir, 'FREIGHT.md'), 'utf8');
  assert.match(content, /- \[ \] Hoist mainsail/);
  assert.ok(lines.find((line) => line.includes('ocean-app')));
});

test('freight:show renders line numbers and state symbols', async () => {
  process.env.NO_COLOR = '1';
  const { vessel, dir } = await setupVessel('harbor');
  const freightPath = path.join(dir, 'FREIGHT.md');
  await writeFile(freightPath, '# Freight for harbor\n- [ ] Open line\n- [~] Working line\n- [x] Done line\n', 'utf8');

  const { lines, output } = collector();
  await freightShow({ vessels: [vessel], vesselArg: 'harbor', output });

  const payload = lines.join('\n');
  assert.match(payload, /  2 \[ \] Open line/);
  assert.match(payload, /  3 \[~\] Working line/);
  assert.match(payload, /  4 \[x\] Done line/);
});

test('freight:done resolves search expressions with prompt fallback', async () => {
  process.env.NO_COLOR = '1';
  const { vessel, dir } = await setupVessel('delta');
  const freightPath = path.join(dir, 'FREIGHT.md');
  await writeFile(freightPath, '- [ ] database backup\n- [ ] database migration\n', 'utf8');

  const promptModule = promptStub(2);
  await freightDone({
    vessels: [vessel],
    vesselArg: 'delta',
    idArg: 'database',
    promptModule,
  });

  const content = await readFile(freightPath, 'utf8');
  assert.match(content, /- \[ \] database backup/);
  assert.match(content, /- \[x\] database migration/);
});

test('freight:unload removes a task when forced', async () => {
  process.env.NO_COLOR = '1';
  const { vessel, dir } = await setupVessel('echo');
  const freightPath = path.join(dir, 'FREIGHT.md');
  await writeFile(freightPath, '- [ ] remove me\n- [ ] keep me\n', 'utf8');

  await freightUnload({
    vessels: [vessel],
    vesselArg: 'echo',
    idArg: '1',
    force: true,
  });

  const content = await readFile(freightPath, 'utf8');
  assert.doesNotMatch(content, /remove me/);
  assert.match(content, /keep me/);
});

test('freight:status aggregates by manifest and supports --deep expansion', async () => {
  process.env.NO_COLOR = '1';
  const root = await mkdtemp(path.join(os.tmpdir(), 'fleet-freight-status-'));
  const manifestPath = path.join(root, '.fleet.yml');

  const alphaDir = path.join(root, 'alpha');
  const betaDir = path.join(root, 'beta');
  await mkdir(alphaDir, { recursive: true });
  await mkdir(betaDir, { recursive: true });

  await writeFile(path.join(alphaDir, 'FREIGHT.md'), '- [ ] alpha open\n- [x] alpha done\n', 'utf8');
  await writeFile(path.join(betaDir, 'FREIGHT.md'), '- [~] beta wip\n', 'utf8');

  const vessels = [
    { name: 'alpha', target: alphaDir, source: manifestPath },
    { name: 'beta', target: betaDir, source: manifestPath },
  ];

  const agg = collector();
  await freightStatus({ vessels, rootManifestPath: manifestPath, output: agg.output });
  const summary = agg.lines.join('\n');
  assert.match(summary, /^alpha: .*open/);
  assert.match(summary, /beta: .*in-progress/);
  assert.equal(summary.split('\n').length, 2); // root vessels only, no manifest line

  const deep = collector();
  await freightStatus({ vessels, rootManifestPath: manifestPath, deep: true, output: deep.output });
  const deepText = deep.lines.join('\n');
  assert.match(deepText, /alpha: .*open/);
  assert.match(deepText, /beta: .*in-progress/);
  assert.ok(deepText.split('\n').length > 1);
});

test('freight:status aggregates sub-fleet manifests when not deep', async () => {
  process.env.NO_COLOR = '1';
  const root = await mkdtemp(path.join(os.tmpdir(), 'fleet-freight-status-'));
  const rootManifest = path.join(root, '.fleet.yml');
  const subManifest = path.join(root, 'sub', 'fleet.yml');

  const rootDir = path.join(root, 'root-vessel');
  const subDir = path.join(root, 'sub', 'vessel');
  await mkdir(rootDir, { recursive: true });
  await mkdir(subDir, { recursive: true });

  await writeFile(path.join(rootDir, 'FREIGHT.md'), '- [ ] root task\n', 'utf8');
  await writeFile(path.join(subDir, 'FREIGHT.md'), '- [ ] sub task\n', 'utf8');

  const vessels = [
    { name: 'root-vessel', target: rootDir, source: rootManifest },
    { name: 'sub-vessel', target: subDir, source: subManifest },
  ];

  const agg = collector();
  await freightStatus({ vessels, rootManifestPath: rootManifest, output: agg.output });
  const text = agg.lines.join('\n');
  const lines = agg.lines;
  assert.ok(lines.some((l) => l.startsWith('root-vessel'))); // root vessel at top level
  assert.ok(lines.some((l) => l.includes('sub/fleet.yml'))); // aggregated sub-fleet line
  assert.ok(!lines.some((l) => l.includes('sub-vessel'))); // sub vessels not expanded without --deep
});

test('freight:show --all nests manifests with optional --deep', async () => {
  process.env.NO_COLOR = '1';
  const root = await mkdtemp(path.join(os.tmpdir(), 'fleet-freight-show-'));
  const rootManifest = path.join(root, '.fleet.yml');
  const subManifest = path.join(root, 'sub', 'fleet.yml');

  const rootDir = path.join(root, 'root-vessel');
  const subDir = path.join(root, 'sub', 'vessel');
  const deepDir = path.join(root, 'sub', 'deep', 'leaf');
  await mkdir(rootDir, { recursive: true });
  await mkdir(subDir, { recursive: true });
  await mkdir(deepDir, { recursive: true });

  await writeFile(path.join(rootDir, 'FREIGHT.md'), '- [ ] root task\n', 'utf8');
  await writeFile(path.join(subDir, 'FREIGHT.md'), '- [ ] sub task\n', 'utf8');
  await writeFile(path.join(deepDir, 'FREIGHT.md'), '- [ ] leaf task\n', 'utf8');

  const vessels = [
    { name: 'root-vessel', target: rootDir, source: rootManifest },
    { name: 'sub-vessel', target: subDir, source: subManifest },
    { name: 'leaf', target: deepDir, source: path.join(root, 'sub', 'deep', 'fleet.yml') },
  ];

  const agg = collector();
  await freightShow({ vessels, showAll: true, rootManifestPath: rootManifest, manifestGraph: new Map([[rootManifest, [subManifest]], [subManifest, [path.join(root, 'sub', 'deep', 'fleet.yml')]]]), output: agg.output });
  const text = agg.lines.join('\n');
  assert.match(text, /root-vessel/);
  assert.match(text, /sub\/fleet\.yml:/);
  assert.ok(!text.includes('leaf task')); // deep manifest not expanded without --deep

  const deep = collector();
  await freightShow({ vessels, showAll: true, deep: true, rootManifestPath: rootManifest, manifestGraph: new Map([[rootManifest, [subManifest]], [subManifest, [path.join(root, 'sub', 'deep', 'fleet.yml')]]]), output: deep.output });
  const deepText = deep.lines.join('\n');
  assert.match(deepText, /leaf/);
  assert.match(deepText, /leaf task/);
});
