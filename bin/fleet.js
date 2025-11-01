#!/usr/bin/env node
import('../src/cli.js').catch((error) => {
  console.error('Fleet CLI failed to start:', error);
  process.exit(1);
});
