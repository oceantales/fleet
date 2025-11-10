import process from 'process';
import { loadFleetConfig, FleetConfigError } from './lib/config.js';
import { checkoutBoats } from './commands/checkout.js';
import { reportStatus } from './commands/status.js';
import { updateBoats } from './commands/update.js';
import { initFleetManifest } from './commands/init.js';

function printUsage() {
  console.log(`Fleet CLI\n\nUsage:\n  fleet <command>\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  checkout        Clone all missing boats to their target paths\n  status          Show branch and git status per boat (flags: -v|--verbose, --show-rebase)\n  update          Rebase clean boats onto their origin branch\n`);
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printUsage();
    return;
  }

  if (command === 'init') {
    await initFleetManifest({ cwd: process.cwd() });
    return;
  }

  let fleet;
  try {
    fleet = await loadFleetConfig({ cwd: process.cwd() });
  } catch (error) {
    if (error instanceof FleetConfigError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    console.error('Failed to load Fleet configuration:', error.message);
    process.exitCode = 1;
    return;
  }

  const boats = fleet.boats;

  switch (command) {
    case 'checkout': {
      await checkoutBoats(boats);
      break;
    }
    case 'status': {
      const statusArgs = argv.slice(1);
      let verbose = false;
      let showRebase = false;

      for (const arg of statusArgs) {
        if (arg === '-v' || arg === '--verbose') {
          verbose = true;
        } else if (arg === '--show-rebase') {
          showRebase = true;
        } else {
          console.error(`Unknown option for status: ${arg}`);
          process.exitCode = 1;
          return;
        }
      }

      await reportStatus(boats, { verbose, showRebase });
      break;
    }
    case 'update': {
      await updateBoats(boats);
      break;
    }
    default: {
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exitCode = 1;
    }
  }
}

await main();
