import process from 'process';
import { createRequire } from 'module';
import path from 'path';
import { access } from 'fs/promises';
import { loadFleetConfig, FleetConfigError } from './lib/config.js';
import { checkoutVessels } from './commands/checkout.js';
import { reportStatus, resolveManifestPath } from './commands/status.js';
import { updateVessels } from './commands/update.js';
import { pushVessels } from './commands/push.js';
import { initFleetManifest } from './commands/init.js';
import { acquireVessel } from './commands/acquire.js';
import {
  freightDone,
  freightInteractive,
  freightLoad,
  freightProgress,
  freightShow,
  freightStatus,
  freightUnload,
} from './commands/freight.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const HELP_FLAGS = new Set(['-h', '--help']);

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function hasHelpFlag(args = []) {
  return args.some((arg) => HELP_FLAGS.has(arg));
}

function printUsage(topic) {
  if (topic && printCommandUsage(topic)) {
    return;
  }

  console.log(`Fleet CLI\n\nUsage:\n  fleet <command> [options]\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  acquire         Acquire a vessel or include a sub-fleet (.fleet.yml)\n  abandon         Remove a vessel (adrift or scuttle)\n  checkout        Clone all missing vessels to their target paths\n  status          Show branch and git status per vessel (flags: -a|--all, --show-rebase, -c|--colors)\n  update          Rebase clean vessels onto their origin branch\n  push            Push clean branches that are ahead of origin\n  freight         Manage vessel freight (TODOs)\n  version         Print the installed Fleet version\n\nUse "fleet help <command>" for detailed examples and flags.`);
}

function printCommandUsage(command) {
  switch (command) {
    case 'freight': {
      console.log(`Usage:
  fleet freight [vessel]

Description:
  Manage freight (TODOs) for a vessel.

Interactive mode:
  fleet freight [vessel]          # Auto-detects vessel from PWD when omitted

Common subcommands:
  fleet freight:load [vessel] <task>       Add new freight line (- [ ])
  fleet freight:show [vessel] | --all      Show freight for one/all vessels
  fleet freight:progress [vessel] <id>     Mark in-progress ([~])
  fleet freight:done [vessel] <id>         Mark done ([x])
  fleet freight:unload [vessel] <id>       Remove a freight line

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'freight:load': {
      console.log(`Usage:
  fleet freight:load [vessel] <task>

Description:
  Add a new freight line (- [ ]) to FREIGHT.md for the given vessel. When run
  inside a vessel directory, the vessel argument may be omitted.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'freight:show': {
      console.log(`Usage:
  fleet freight:show [vessel]
  fleet freight:show --all [--deep]

Description:
  Display freight for a vessel or for all vessels with FREIGHT.md files.

Options:
  --all         Show freight for every vessel
  --deep        Expand sub-fleets; list vessels under each manifest
  -h, --help    Show this help message`);
      return true;
    }
    case 'freight:status': {
      console.log(`Usage:
  fleet freight:status [--deep]

Description:
  Summarize freight across the fleet. By default, aggregates by sub-fleet
  (manifest). Use --deep to expand to per-vessel detail.

Options:
  --deep       Show per-vessel freight counts
  -h, --help   Show this help message`);
      return true;
    }
    case 'freight:progress': {
      console.log(`Usage:
  fleet freight:progress [vessel] <id>

Description:
  Mark a freight line as in-progress ([~]). <id> accepts a line number or a
  search expression. When omitted, vessel is auto-detected from PWD.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'freight:done': {
      console.log(`Usage:
  fleet freight:done [vessel] <id>

Description:
  Mark a freight line as done ([x]). <id> accepts a line number or a search
  expression. When omitted, vessel is auto-detected from PWD.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'freight:unload': {
      console.log(`Usage:
  fleet freight:unload [vessel] <id> [--force]

Description:
  Remove a freight line. <id> accepts a line number or a search expression.
  When omitted, vessel is auto-detected from PWD. Prompts for confirmation
  unless --force is supplied.

Options:
  --force       Skip confirmation
  -h, --help    Show this help message`);
      return true;
    }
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
  fleet acquire <remote|path> [description] [--name <name>]

  fleet acquire [--fleet] <path> [--name <name>]

Description:
  Acquire a vessel from a remote hub or existing vessel berth. For paths,
  Fleet reads the repo's origin and uses the repo path as the target.

  Supplying a .fleet.yml file automatically switches to sub-fleet mode, so
  --fleet is optional when the argument already points to a manifest file.
  When including a sub-fleet, Fleet adds it to the nearest manifest's includes
  list instead of creating a vessel entry.

Options:
  --fleet [path]  Include the specified sub-fleet (.fleet.yml) instead of adding a vessel; when path is omitted, use the positional <path>
  --name <name>   Optional label to store with the vessel or included sub-fleet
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
  -c, --colors     Force color output (default: auto).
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
      let fleetMode = false;
      let providedName = null;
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
        if (arg.startsWith('--fleet=')) {
          fleetMode = true;
          if (!fleetPath) {
            fleetPath = arg.slice('--fleet='.length);
          }
          continue;
        }
        if (arg === '--fleet-name' || arg === '--name') {
          const next = commandArgs[i + 1];
          if (!next || next.startsWith('-')) {
            console.error('Missing name after --name');
            process.exitCode = 1;
            return;
          }
          providedName = next;
          i += 1;
          continue;
        }
        if (arg.startsWith('--fleet-name=')) {
          providedName = arg.slice('--fleet-name='.length);
          if (!providedName) {
            console.error('Missing name after --name');
            process.exitCode = 1;
            return;
          }
          continue;
        }
        if (arg.startsWith('--name=')) {
          providedName = arg.slice('--name='.length);
          if (!providedName) {
            console.error('Missing name after --name');
            process.exitCode = 1;
            return;
          }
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
      const descriptionText = positional.slice(1).join(' ').trim();
      const description = descriptionText.length > 0 ? descriptionText : undefined;

      try {
        await acquireVessel({
          manifestPath: fleet.manifestPath,
          existingVessels: vessels,
          target,
          name: providedName,
          description,
          fleetPath,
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
      let forceColors = false;
      let targetArg = null;

      for (const arg of statusArgs) {
        if (arg === '-a' || arg === '--all') {
          showAll = true;
        } else if (arg === '-c' || arg === '--colors') {
          forceColors = true;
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

      let statusFleet = fleet;
      if (targetArg) {
        const resolvedTarget = path.resolve(resolveManifestPath(targetArg, process.cwd()));
        const alreadyLoaded = statusFleet.manifestGraph?.has(resolvedTarget);
        if (!alreadyLoaded && (await fileExists(resolvedTarget))) {
          try {
            statusFleet = await loadFleetConfig({ cwd: path.dirname(resolvedTarget) });
          } catch (error) {
            console.error(error.message ?? error);
            process.exitCode = 1;
            return;
          }
        }
      }

      await reportStatus(statusFleet.vessels, {
        showAll,
        showRebase,
        deep,
        forceColors,
        rootManifestPath: statusFleet.manifestPath,
        manifestGraph: statusFleet.manifestGraph,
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
    case 'freight:load': {
      let vesselArg = null;
      let taskText = '';
      if (commandArgs.length >= 2 && !commandArgs[0].startsWith('-')) {
        vesselArg = commandArgs[0];
        taskText = commandArgs.slice(1).join(' ');
      } else {
        taskText = commandArgs.join(' ');
      }

      try {
        await freightLoad({ vessels, vesselArg, taskText });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight:show': {
      let showAll = false;
      let deep = false;
      const positional = [];
      for (const arg of commandArgs) {
        if (arg === '--all') {
          showAll = true;
        } else if (arg === '--deep') {
          deep = true;
        } else if (arg.startsWith('-')) {
          console.error(`Unknown option for freight:show: ${arg}`);
          process.exitCode = 1;
          return;
        } else {
          positional.push(arg);
        }
      }

      if (showAll && positional.length > 0) {
        console.error('Do not mix vessel argument with --all for freight:show.');
        process.exitCode = 1;
        return;
      }

      const vesselArg = positional[0] ?? null;
      try {
        await freightShow({ vessels, vesselArg, showAll, deep, rootManifestPath: fleet.manifestPath, manifestGraph: fleet.manifestGraph });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight:status': {
      let deep = false;
      for (const arg of commandArgs) {
        if (arg === '--deep') {
          deep = true;
        } else if (arg.startsWith('-')) {
          console.error(`Unknown option for freight:status: ${arg}`);
          process.exitCode = 1;
          return;
        } else {
          console.error('freight:status does not take positional arguments.');
          process.exitCode = 1;
          return;
        }
      }

      try {
        await freightStatus({
          vessels,
          deep,
          rootManifestPath: fleet.manifestPath,
          manifestGraph: fleet.manifestGraph,
        });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight:progress': {
      const positional = commandArgs.filter((arg) => !arg.startsWith('-'));
      if (positional.length === 0) {
        console.error('Task id required: fleet freight:progress [vessel] <id>');
        process.exitCode = 1;
        return;
      }
      const vesselArg = positional.length > 1 ? positional[0] : null;
      const idArg = positional.length > 1 ? positional[1] : positional[0];

      try {
        await freightProgress({ vessels, vesselArg, idArg });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight:done': {
      const positional = commandArgs.filter((arg) => !arg.startsWith('-'));
      if (positional.length === 0) {
        console.error('Task id required: fleet freight:done [vessel] <id>');
        process.exitCode = 1;
        return;
      }
      const vesselArg = positional.length > 1 ? positional[0] : null;
      const idArg = positional.length > 1 ? positional[1] : positional[0];

      try {
        await freightDone({ vessels, vesselArg, idArg });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight:unload': {
      let force = false;
      const positional = [];
      for (const arg of commandArgs) {
        if (arg === '--force' || arg === '-f') {
          force = true;
        } else if (arg.startsWith('-')) {
          console.error(`Unknown option for freight:unload: ${arg}`);
          process.exitCode = 1;
          return;
        } else {
          positional.push(arg);
        }
      }

      if (positional.length === 0) {
        console.error('Task id required: fleet freight:unload [vessel] <id> [--force]');
        process.exitCode = 1;
        return;
      }

      const vesselArg = positional.length > 1 ? positional[0] : null;
      const idArg = positional.length > 1 ? positional[1] : positional[0];

      try {
        await freightUnload({ vessels, vesselArg, idArg, force });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'freight': {
      const vesselArg = commandArgs.find((arg) => !arg.startsWith('-')) || null;
      try {
        await freightInteractive({ vessels, vesselArg });
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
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
