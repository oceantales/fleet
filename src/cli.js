import process from 'process';
import { createRequire } from 'module';
import { loadFleetConfig, FleetConfigError } from './lib/config.js';
import { checkoutVessels } from './commands/checkout.js';
import { reportStatus } from './commands/status.js';
import { updateVessels } from './commands/update.js';
import { pushVessels } from './commands/push.js';
import { initFleetManifest } from './commands/init.js';
import { acquireVessel } from './commands/acquire.js';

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

  console.log(`Fleet CLI\n\nUsage:\n  fleet <command> [options]\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  acquire         Acquire a vessel or include a sub-fleet (.fleet.yml)\n  abandon         Remove a vessel (adrift or scuttle)\n  checkout        Clone all missing vessels to their target paths\n  status          Show branch and git status per vessel (flags: -a|--all, --show-rebase)\n  update          Rebase clean vessels onto their origin branch\n  push            Push clean branches that are ahead of origin\n  version         Print the installed Fleet version\n\nUse "fleet help <command>" for detailed examples and flags.`);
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
    case 'abandon': {
      console.log(`Usage:
  fleet abandon <vessel> [--scuttle|--adrift] [-y|--yes]

Description:
  Remove a vessel from the manifest. Default is adrift (keep files). Use
  --scuttle to also delete the target directory (prompts unless -y is given).

Options:
  --adrift        Remove from manifest only (default)
  --scuttle       Remove and delete target directory
  -y, --yes       Skip confirmation when scuttling
  -h, --help      Show this help message`);
      return true;
    }
    case 'acquire': {
      console.log(`Usage:
  fleet acquire <remote|path> [name] [description]

  fleet acquire --fleet [<path>] [--fleet-name <name>] [--name <name>]

Description:
  Acquire a vessel from a remote hub or existing vessel berth. For paths,
  Fleet reads the repo's origin and uses the repo path as the target.

  With --fleet, include another fleet manifest (sub-fleet) into the nearest
  manifest's includes list instead of adding a vessel entry.

Options:
  --fleet [path]  Include the specified sub-fleet (.fleet.yml) instead of adding a vessel; when path is omitted, use positional <path>
  --fleet-name    Optional label to store with the included sub-fleet (alias: --name)
  -h, --help    Show this help message`);
      return true;
    }
    case 'checkout': {
      console.log(`Usage:
  fleet checkout

Description:
  Clone all missing vessels to their configured targets.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'status': {
      console.log(`Usage:
  fleet status [options] [vessel|sub-fleet|path]

Description:
  Show branch and git status per vessel, focusing on repos that need attention.
  Provide a vessel name, sub-fleet name, or manifest path (directory or .fleet.yml)
  to scope the report to that fleet and its descendants.

Options:
  -a, --all        Show every vessel/fleet, even if clean and in sync.
  --show-rebase    Include rebase guidance vs origin/main.
  --deep           Expand fleets into grouped vessel listings.
  -h, --help       Show this help message`);
      return true;
    }
    case 'update': {
      console.log(`Usage:
  fleet update

Description:
  Fetch and rebase clean vessels onto their remote branch.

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

  const vessels = fleet.vessels;

  switch (normalizedCommand) {
    case 'acquire': {
      let fleetPath = null;
      let fleetName = null;
      let fleetMode = false;
      const positional = [];

      for (let i = 0; i < commandArgs.length; i += 1) {
        const arg = commandArgs[i];
        if (arg === '--fleet') {
          fleetMode = true;
          const next = commandArgs[i + 1];
          if (next && !next.startsWith('-') && !fleetPath) {
            fleetPath = next;
            i += 1;
          }
          continue;
        }
        if (arg === '--fleet-name' || arg === '--name') {
          const next = commandArgs[i + 1];
          if (!next || next.startsWith('-')) {
            console.error('Missing name after --fleet-name/--name');
            process.exitCode = 1;
            return;
          }
          fleetName = next;
          i += 1;
          continue;
        }
        positional.push(arg);
      }

      if (fleetMode && !fleetPath && positional.length > 0) {
        fleetPath = positional.shift();
      }

      if (fleetMode && !fleetPath) {
        console.error('Missing sub-fleet path. Provide it as --fleet <path> or positional when --fleet is set.');
        process.exitCode = 1;
        return;
      }

      if (fleetMode && positional.length > 0) {
        console.error('Do not mix --fleet with vessel parameters. Provide only a sub-fleet path.');
        process.exitCode = 1;
        return;
      }

      const target = positional[0];
      const nameArg = positional[1];
      const descriptionText = positional.slice(2).join(' ').trim();
      const description = descriptionText.length > 0 ? descriptionText : undefined;

      try {
        await acquireVessel({
          manifestPath: fleet.manifestPath,
          existingVessels: vessels,
          target,
          name: nameArg,
          description,
          fleetPath,
          fleetName,
        });
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      }
      break;
    }
    case 'abandon': {
      const nameArg = commandArgs.find((arg) => !arg.startsWith('-'));
      const options = new Set(commandArgs.filter((arg) => arg.startsWith('-')));
      const scuttle = options.has('--scuttle');
      const adrift = options.has('--adrift');
      const assumeYes = options.has('-y') || options.has('--yes');

      if (scuttle && adrift) {
        console.error('Choose either --scuttle or --adrift, not both.');
        process.exitCode = 1;
        return;
      }

      const modeScuttle = scuttle || (!adrift && options.has('--scuttle'));

      if (!nameArg) {
        console.error('Vessel name required: fleet abandon <name> [--scuttle|--adrift] [-y|--yes]');
        process.exitCode = 1;
        return;
      }

      try {
        const { abandonVessel } = await import('./commands/abandon.js');
        await abandonVessel({
          manifestPath: fleet.manifestPath,
          vesselName: nameArg,
          scuttle: modeScuttle,
          assumeYes,
        });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'checkout': {
      await checkoutVessels(vessels);
      break;
    }
    case 'status': {
      const statusArgs = commandArgs;
      let showAll = false;
      let showRebase = false;
      let deep = false;
      let targetArg = null;

      for (const arg of statusArgs) {
        if (arg === '-a' || arg === '--all') {
          showAll = true;
        } else if (arg === '--show-rebase') {
          showRebase = true;
        } else if (arg === '--deep') {
          deep = true;
        } else if (!arg.startsWith('-') && targetArg === null) {
          targetArg = arg;
        } else {
          console.error(`Unknown option for status: ${arg}`);
          process.exitCode = 1;
          return;
        }
      }

      await reportStatus(vessels, {
        showAll,
        showRebase,
        deep,
        rootManifestPath: fleet.manifestPath,
        manifestGraph: fleet.manifestGraph,
        targetArg,
      });
      break;
    }
    case 'update': {
      await updateVessels(vessels);
      break;
    }
    case 'push': {
      await pushVessels(vessels);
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
