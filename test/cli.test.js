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

test('fleet version reports the package version', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['version']);
  assert.equal(output, `fleet v${pkg.version}`);
});

test('legacy --version flag still works', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['--version']);
  assert.equal(output, `fleet v${pkg.version}`);
});

test('fleet acquire -h prints command-specific help', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['acquire', '-h']);
  assert.match(output, /fleet acquire <remote\|path> \[description\] \[--name <name>\]/);
  assert.match(output, /remote hub or existing vessel berth/i);
});

test('fleet crew shows namespace help', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['crew']);
  assert.match(output, /fleet crew <subcommand> \[options\]/);
  assert.match(output, /init\s+Scaffold and acquire an agents vessel/);
  assert.match(output, /muster\s+Distribute crew files/);
});

test('fleet crew init --help shows crew-init usage', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['crew', 'init', '--help']);
  assert.match(output, /fleet crew init \[--name <name>\] \[--target <path>\]/);
  assert.match(output, /default: agents/);
});
