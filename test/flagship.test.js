import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildFleetTopologyBlock, resolveFlagshipBearings } from '../src/lib/flagship.js';

const source = '/fleet/.fleet.yml';
const vessel = (name, target, flagship) => ({
  name,
  target: path.join('/fleet', target),
  source,
  ...(flagship === undefined ? {} : { flagship }),
});

test('resolves split bearings from content-hub direct flagship', () => {
  assert.deepEqual(
    resolveFlagshipBearings([
      vessel('helm', 'helm'),
      vessel('content-hub', 'content-hub', 'helm'),
    ]),
    {
      mode: 'split',
      base_root: '/fleet/content-hub',
      overlay_root: '/fleet/helm/content-hub',
      flagship_vessel: 'helm',
    },
  );
});

test('resolves legacy and base-only fleets without guessing', () => {
  assert.equal(resolveFlagshipBearings([vessel('app', 'app')]).mode, 'legacy');
  assert.deepEqual(
    resolveFlagshipBearings([vessel('content-hub', 'content-hub')]),
    { mode: 'split', base_root: '/fleet/content-hub', overlay_root: null, flagship_vessel: null },
  );
});

test('fails closed on an unknown content-hub flagship', () => {
  assert.throws(
    () => resolveFlagshipBearings([vessel('content-hub', 'content-hub', 'ghost-ship')]),
    /ghost-ship/,
  );
});

test('builds topology block only for fleets carrying content-hub', () => {
  const block = buildFleetTopologyBlock({
    fleetCrew: { agents: ['/fleet/agents/agents'] },
    vessels: [vessel('helm', 'helm'), vessel('content-hub', 'content-hub', 'helm')],
  });
  assert.match(block, /Agents\/crew repo: \/fleet\/agents/);
  assert.match(block, /Content-hub base repo: \/fleet\/content-hub/);
  assert.match(block, /Flagship vessel: helm/);
  assert.match(block, /only to that flagship overlay/);
  assert.equal(buildFleetTopologyBlock({ fleetCrew: {}, vessels: [vessel('app', 'app')] }), null);
});

test('names the crew repo from directory conventions when agents_md is unset', () => {
  const block = buildFleetTopologyBlock({
    fleetCrew: { agents: ['/fleet/agents/agents'], agents_md: null },
    vessels: [vessel('helm', 'helm'), vessel('content-hub', 'content-hub', 'helm')],
  });
  assert.match(block, /Agents\/crew repo: \/fleet\/agents$/m);
});

test('identifies base-only fleets and prohibits sphere-confidential writes', () => {
  const block = buildFleetTopologyBlock({
    fleetCrew: { agents: ['/fleet/agents/agents'] },
    vessels: [vessel('content-hub', 'content-hub')],
  });
  assert.match(block, /Flagship overlay: none \(base-only fleet\)/);
  assert.match(block, /may write only neutral fetched content to the base/);
});
