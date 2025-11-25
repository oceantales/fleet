import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { scopeVessels } from '../src/commands/status.js';

const homeFleetManifest = path.join(os.homedir(), '.fleet.yml');
const otherManifest = path.join(os.homedir(), 'projects', '.fleet.yml');

const vessels = [
  { name: 'home-fleet', source: homeFleetManifest },
  { name: 'project-fleet', source: otherManifest },
];

test('status scope expands ~ to the home fleet manifest', () => {
  const scoped = scopeVessels(vessels, {
    targetArg: '~',
    cwd: path.join(os.homedir(), 'fleet'),
  });

  assert.deepEqual(scoped.map((v) => v.name), ['home-fleet', 'project-fleet']);
});

test('status scope honors explicit ~/.fleet.yml reference', () => {
  const scoped = scopeVessels(vessels, {
    targetArg: '~/.fleet.yml',
    cwd: path.join(os.homedir(), 'fleet'),
  });

  assert.deepEqual(scoped.map((v) => v.name), ['home-fleet', 'project-fleet']);
});
