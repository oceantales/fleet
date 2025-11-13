import process from 'process';
import { createRequire } from 'module';
import { loadFleetConfig, FleetConfigError } from './lib/config.js';
import { checkoutBoats } from './commands/checkout.js';
import { reportStatus } from './commands/status.js';
import { updateBoats } from './commands/update.js';
import { pushBoats } from './commands/push.js';
import { initFleetManifest } from './commands/init.js';
import { addBoatEntry } from './commands/add.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

function printUsage() {
  console.log(`Fleet CLI\n\nUsage:\n  fleet <command>\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  add             Append a boat to the nearest manifest (fleet add <remote> [name] [description])\n  checkout        Clone all missing boats to their target paths\n  status          Show branch and git status per boat (flags: -a|--all, --show-rebase)\n  update          Rebase clean boats onto their origin branch\n  push            Push clean branches that are ahead of origin\n  --version       Print the installed Fleet version\n`);
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printUsage();
    return;
  }

  if (command === '--version' || command === '-v') {
    console.log(`fleet v${pkg.version}`);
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
    case 'add': {
      const remote = argv[1];
      const nameArg = argv[2];
      const descriptionText = argv.slice(3).join(' ').trim();
      const description = descriptionText.length > 0 ? descriptionText : undefined;

      try {
        await addBoatEntry({
          manifestPath: fleet.manifestPath,
          existingBoats: boats,
          remote,
          name: nameArg,
          description,
        });
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      }
      break;
    }
    case 'checkout': {
      await checkoutBoats(boats);
      break;
    }
    case 'status': {
      const statusArgs = argv.slice(1);
      let showAll = false;
      let showRebase = false;

      for (const arg of statusArgs) {
        if (arg === '-a' || arg === '--all') {
          showAll = true;
        } else if (arg === '--show-rebase') {
          showRebase = true;
        } else {
          console.error(`Unknown option for status: ${arg}`);
          process.exitCode = 1;
          return;
        }
      }

      await reportStatus(boats, { showAll, showRebase });
      break;
    }
    case 'update': {
      await updateBoats(boats);
      break;
    }
    case 'push': {
      await pushBoats(boats);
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
