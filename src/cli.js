import process from 'process';
import { createRequire } from 'module';
import { loadFleetConfig, FleetConfigError } from './lib/config.js';
import { checkoutBoats } from './commands/checkout.js';
import { reportStatus } from './commands/status.js';
import { updateBoats } from './commands/update.js';
import { pushBoats } from './commands/push.js';
import { initFleetManifest } from './commands/init.js';
import { acquireBoat } from './commands/acquire.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const HELP_FLAGS = new Set(['-h', '--help']);

function hasHelpFlag(args = []) {
  return args.some((arg) => HELP_FLAGS.has(arg));
}

function printUsage(topic) {
  if (topic && printCommandUsage(topic)) {
    return;
  }

  console.log(`Fleet CLI\n\nUsage:\n  fleet <command> [options]\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  acquire         Acquire a boat from a remote hub or existing boat berth (fleet acquire <remote|path> [name] [description])\n  checkout        Clone all missing boats to their target paths\n  status          Show branch and git status per boat (flags: -a|--all, --show-rebase)\n  update          Rebase clean boats onto their origin branch\n  push            Push clean branches that are ahead of origin\n  version         Print the installed Fleet version\n\nUse "fleet help <command>" for detailed examples and flags.`);
}

function printCommandUsage(command) {
  switch (command) {
    case 'init': {
      console.log(`Usage:
  fleet init

Description:
  Scaffold a commented .fleet.yml in the current directory.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'acquire': {
      console.log(`Usage:
  fleet acquire <remote|path> [name] [description]

Description:
  Acquire a boat from a remote hub or existing boat berth. For paths,
  Fleet reads the repo's origin and uses the repo path as the target.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'checkout': {
      console.log(`Usage:
  fleet checkout

Description:
  Clone all missing boats to their configured targets.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'status': {
      console.log(`Usage:
  fleet status [options]

Description:
  Show branch and git status per boat, focusing on repos that need attention.

Options:
  -a, --all        Show every boat, even if clean and in sync.
  --show-rebase    Include rebase guidance vs origin/main.
  -h, --help       Show this help message`);
      return true;
    }
    case 'update': {
      console.log(`Usage:
  fleet update

Description:
  Fetch and rebase clean boats onto their remote branch.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'push': {
      console.log(`Usage:
  fleet push

Description:
  Fetch origin and push branches that are ahead of their tracking branch.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'version': {
      console.log(`Usage:
  fleet version

Description:
  Print the installed Fleet version.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    default:
      return false;
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const commandRaw = argv[0];

  if (!commandRaw) {
    printUsage();
    return;
  }

  if (commandRaw === 'help') {
    printUsage(argv[1]);
    return;
  }

  if (commandRaw === '--help' || commandRaw === '-h') {
    printUsage();
    return;
  }

  const normalizedCommand =
    commandRaw === '--version' || commandRaw === '-v' ? 'version' : commandRaw;
  const commandArgs = argv.slice(1);

  if (hasHelpFlag(commandArgs)) {
    if (!printCommandUsage(normalizedCommand)) {
      console.error(`Unknown command: ${normalizedCommand}`);
      printUsage();
      process.exitCode = 1;
    }
    return;
  }

  if (normalizedCommand === 'version') {
    console.log(`fleet v${pkg.version}`);
    return;
  }

  if (normalizedCommand === 'init') {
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

  switch (normalizedCommand) {
    case 'acquire': {
      const target = commandArgs[0];
      const nameArg = commandArgs[1];
      const descriptionText = commandArgs.slice(2).join(' ').trim();
      const description = descriptionText.length > 0 ? descriptionText : undefined;

      try {
        await acquireBoat({
          manifestPath: fleet.manifestPath,
          existingBoats: boats,
          target,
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
      const statusArgs = commandArgs;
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
      console.error(`Unknown command: ${normalizedCommand}`);
      printUsage();
      process.exitCode = 1;
    }
  }
}

await main();
