import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { checkoutVessels } from '../src/commands/checkout.js';
import { captureOutput, cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

afterEach(cleanupTempPaths);

test('checkout keeps shadow vessels in fleet-wide operations', async () => {
  const tempDir = await createTempDir('fleet-checkout-');
  const ordinaryTarget = path.join(tempDir, 'ordinary');
  const shadowTarget = path.join(tempDir, 'support-index');
  await mkdir(ordinaryTarget);
  await mkdir(shadowTarget);

  const { logs } = await captureOutput(() =>
    checkoutVessels([
      {
        name: 'ordinary',
        remote: 'git@example.com:ordinary.git',
        target: ordinaryTarget,
        shadow: false,
      },
      {
        name: 'support-index',
        remote: 'git@example.com:support-index.git',
        target: shadowTarget,
        shadow: true,
      },
    ]),
  );

  assert(logs.some((line) => line.includes('[skip] ordinary:')));
  assert(logs.some((line) => line.includes('[skip] support-index:')));
});
