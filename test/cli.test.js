import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
let runCounter = 0;

async function runCliWithArgs(args) {
  const previousArgv = process.argv;
  const previousLog = console.log;
  let output = '';
  process.argv = ['node', 'fleet', ...args];
  console.log = (...messages) => {
    output += `${messages.join(' ')}\n`;
  };

  try {
    runCounter += 1;
    const moduleUrl = new URL(`../src/cli.js?test=${runCounter}`, import.meta.url);
    await import(moduleUrl);
  } finally {
    process.argv = previousArgv;
    console.log = previousLog;
  }

  return output.trim();
}

test('fleet --version reports the package version', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['--version']);
  assert.equal(output, `fleet v${pkg.version}`);
});

test('fleet -v reports the package version', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['-v']);
  assert.equal(output, `fleet v${pkg.version}`);
});
