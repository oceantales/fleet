import process from 'process';
import { createRequire } from 'module';
import path from 'path';
import { format } from 'node:util';
import { access } from 'fs/promises';
import os from 'os';
import dotenv from 'dotenv';
import { loadFleetConfig, FleetConfigError, FleetConfigNotFoundError } from './lib/config.js';
import { checkoutVessels } from './commands/checkout.js';
import { reportStatus, resolveManifestPath } from './commands/status.js';
import { updateVessels } from './commands/update.js';
import { pushVessels } from './commands/push.js';
import { initFleetManifest } from './commands/init.js';
import { acquireVessel } from './commands/acquire.js';
import { flagVessel, runVesselBacklog, runVesselScript } from './commands/vessel.js';
import { musterVessels } from './commands/muster.js';
import { runPostMusterHook } from './lib/hooks.js';
import { crewInit } from './commands/crew-init.js';
import { listLogbooks, searchLogbooks } from './commands/logbooks.js';
import { reanchorVessel } from './commands/reanchor.js';
import { transferVessel } from './commands/transfer.js';
import { printFlagshipBearings } from './commands/flagship.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const HELP_FLAGS = new Set(['-h', '--help']);

async function loadEnvFile(filePath) {
  try {
    const { readFile } = await import('fs/promises');
    const content = await readFile(filePath, 'utf-8');
    const vars = dotenv.parse(content);
    for (const [key, value] of Object.entries(vars)) {
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch {
    // Ignore missing files
  }
}

async function loadEnvFiles(cwd) {
  await loadEnvFile(path.join(os.homedir(), '.config', 'fleet', '.env'));
  await loadEnvFile(path.join(cwd, '.env'));
}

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

function parseCacheTtl(envValue) {
  const parsed = Number(envValue);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return 8;
}

function createMusterStyles() {
  const disabled = !process.stdout.isTTY || 'NO_COLOR' in process.env;
  const wrap = (open, close) => (text) => (disabled ? text : `\u001b[${open}m${text}\u001b[${close}m`);

  return {
    yellow: wrap(33, 39),
    red: wrap(31, 39),
    cyan: wrap(36, 39),
    green: wrap(32, 39),
    dim: wrap(2, 22),
    bold: wrap(1, 22),
  };
}

function colorizeMusterLine(line, styles) {
  if (line.startsWith('[warn]')) {
    return styles.yellow(line);
  }
  if (line.startsWith('[error]')) {
    return styles.red(line);
  }
  if (line.startsWith('[block]')) {
    return styles.cyan(line);
  }
  if (line.startsWith('[muster]')) {
    return styles.bold(styles.green(line));
  }
  if (line.startsWith('[skip]')) {
    return styles.dim(line);
  }
  if (line.startsWith('[dry-run]')) {
    return styles.cyan(line);
  }

  return line;
}

function colorizeMusterMessage(message, styles) {
  return String(message)
    .split('\n')
    .map((line) => colorizeMusterLine(line, styles))
    .join('\n');
}

async function withMusterColors(enabled, action) {
  if (!enabled) {
    return action();
  }

  const styles = createMusterStyles();
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;

  const wrapConsole = (original) =>
    (...args) => {
      const message = format(...args);
      original(colorizeMusterMessage(message, styles));
    };

  console.log = wrapConsole(originalLog);
  console.warn = wrapConsole(originalWarn);
  console.error = wrapConsole(originalError);

  try {
    return await action();
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
  }
}

function printUsage(topic) {
  if (topic && printCommandUsage(topic)) {
    return;
  }

  console.log(`Fleet CLI\n\nUsage:\n  fleet <command> [options]\n\nCommands:\n  init            Scaffold a commented .fleet.yml in the current directory\n  acquire         Acquire a vessel or include a sub-fleet (.fleet.yml)\n  abandon         Remove a vessel (adrift or scuttle)\n  checkout        Clone all missing vessels to their target paths\n  crew            Manage coding assistant crew (init, muster)\n  muster          Alias for \"crew muster\"\n  ensign          Print this fleet's declared ensign\n  logbooks        Manage and search agent logbooks (research, reviews, etc.)\n  status          Show visible vessel status (flags: -a|--all, --with-shadow, -v|--verbose, --show-rebase, --backlog, --crew)\n  update          Rebase clean vessels onto their origin branch\n  push            Push clean branches that are ahead of origin\n  vessel          Vessel operations (flag, backlog, reanchor, transfer, commission, sail, anchor)\n  version         Print the installed Fleet version\n\nUse \"fleet help <command>\" for detailed examples and flags.`);
  console.log('  flagship        Resolve content-hub and flagship bearings');
}

function printCommandUsage(command) {
  switch (command) {
    case 'init': {
      console.log(`Usage:
  fleet init

Description:
  Scaffold a commented .fleet.yml in the current directory. This is the first
  step in establishing a new fleet manifest to manage multiple repositories.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'abandon': {
      console.log(`Usage:
  fleet abandon <vessel> [--scuttle|--adrift] [-y|--yes]

Description:
  Remove a vessel from the manifest. Default is adrift (keep files). This
  de-registers a project from the fleet's management without necessarily
  deleting the source code. Use --scuttle to also delete the target directory
  (prompts unless -y is given).

Options:
  --adrift        Remove from manifest only (default)
  --scuttle       Remove and delete target directory
  -y, --yes       Skip confirmation when scuttling
  -h, --help      Show this help message`);
      return true;
    }
    case 'acquire': {
      console.log(`Usage:
  fleet acquire <remote|path> [target] [--name <name>] [--description <text>] [--checkout] [--muster] [-y|--yes]

  fleet acquire [--fleet] <path> [--name <name>]

  fleet acquire --launch <name> [target] [--provider gitlab|github] [--org <org>] [--local-only] [--private|--public]

Description:
  Acquire a vessel from a remote hub or existing vessel berth. This brings
  existing projects under Fleet's management, or initializes new ones with
  --launch. Vessels can be individual repositories or entire sub-fleets.

  The target path is relative to the manifest directory and the vessel name is
  automatically appended (e.g., acquire remote.git apps/ creates target
  apps/vessel-name).

  Supplying a .fleet.yml file automatically switches to sub-fleet mode, so
  --fleet is optional when the argument already points to a manifest file.
  When including a sub-fleet, Fleet adds it to the nearest manifest's includes
  list instead of creating a vessel entry.

  Use --launch to create a new vessel: creates a local git repository.
  Relative launch targets are stored relative to the manifest; omitting target
  uses the vessel name as the default berth.
  Use --provider or FLEET_DEFAULT_PROVIDER to also create a remote repository.

Options:
  --fleet [path]  Include the specified sub-fleet (.fleet.yml) instead of adding a vessel; when path is omitted, use the positional <path>
  --launch        Create a new vessel (local git repository)
  --provider      Git provider: gitlab or github (uses glab/gh CLI). Overrides FLEET_DEFAULT_PROVIDER env var.
  --org           Organization or group namespace for the remote repository. Defaults to authenticated user.
  --local-only    Create local repo only, ignore FLEET_DEFAULT_PROVIDER env var
  --private       Make the repository private (default)
  --public        Make the repository public
  --name <name>   Optional label to store with the vessel or included sub-fleet
  --description   Optional description for the vessel
  --checkout      Clone newly acquired vessels after manifest update
  --muster        Run muster after checkout (requires --checkout)
  -y, --yes       Auto-confirm transfer when vessel is owned by another fleet
  -h, --help    Show this help message`);
      return true;
    }
    case 'checkout': {
      console.log(`Usage:
  fleet checkout [--muster]

Description:
  Clone all missing vessels to their configured targets. This ensures your
  local workspace reflects the state defined in the fleet manifest, bringing
  all missing projects into their designated berths.

Options:
  --muster       Run muster for each vessel after clone
  -h, --help    Show this help message`);
      return true;
    }
    case 'muster': {
      console.log(`Usage:
  fleet muster [vessel|sub-fleet|path] [--dry-run] [--fit-out] [--no-stow] [--no-color]

Description:
  Alias for \"fleet crew muster\". Distribute crew files into vessel
  workspaces by creating relative symlinks. This "provisioning" step wires
  your coding assistants (crew) into each project, enabling them to work
  with local context and store findings.

Options:
  --dry-run   Show planned symlink and stowage changes and the post_muster
              hook without writing or running anything
  --fit-out   Fit out missing per-vessel crew stubs before symlinking
  --no-stow   Stow this run's ignore rules in .git/info/exclude, not .gitignore
  --no-color  Disable colored muster output
  -h, --help  Show this help message`);
      return true;
    }
    case 'flagship': {
      console.log(`Usage:
  fleet flagship bearings

Description:
  Resolve this fleet's content-hub base and flagship overlay roots as JSON.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'ensign': {
      console.log(`Usage:
  fleet ensign

Description:
  Print the ensign declared in the active fleet manifest. Exits non-zero when
  this fleet declares no ensign.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'crew': {
      console.log(`Usage:
  fleet crew <subcommand> [options]

Description:
  Manage coding assistant crew operations.

Subcommands:
  init           Scaffold and acquire an agents vessel, then wire crew config
  muster         Distribute crew files into vessel workspaces

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'crew init': {
      console.log(`Usage:
  fleet crew init [--name <name>] [--target <path>]

Description:
  Scaffold a new agents vessel, initialize git, acquire it into the manifest,
  and wire fleet and vessel crew paths.

Options:
  --name <name>    Override the vessel name (default: agents)
  --target <path>  Override scaffold directory (default: <manifest-dir>/<name>)
  -h, --help       Show this help message`);
      return true;
    }
    case 'crew muster': {
      console.log(`Usage:
  fleet crew muster [vessel|sub-fleet|path] [--dry-run] [--fit-out] [--no-stow] [--no-color]

Description:
  Distribute crew files into vessel workspaces by creating relative symlinks.
  This "provisioning" step wires your coding assistants (crew) into each
  project, enabling them to work with local context and store findings.

Options:
  --dry-run   Show planned symlink and stowage changes and the post_muster
              hook without writing or running anything
  --fit-out   Fit out missing per-vessel crew stubs before symlinking
  --no-stow   Stow this run's ignore rules in .git/info/exclude, not .gitignore
  --no-color  Disable colored muster output
  -h, --help  Show this help message`);
      return true;
    }
    case 'logbooks': {
      console.log(`Usage:
  fleet logbooks [vessel|sub-fleet|path]
  fleet logbooks search <pattern> [vessel|sub-fleet|path]

Description:
  Manage and search agent logbooks across the fleet. In the Fleet ecosystem,
  coding assistants (the "crew") often store their output in specific
  directories like doc/research/ or doc/reviews/. The logbooks command makes
  this distributed information easily queryable without having to manually
  search through every repository.

  List:   Shows configured logbook directories and whether they exist locally.
  Search: Performs a live fleet-wide search across all declared logbooks.
          Uses ripgrep (rg) if available, falling back to grep.

Examples:
  fleet logbooks                    List all logbook berths
  fleet logbooks search "performance"
  fleet logbooks search "security" apps/

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'vessel': {
      console.log(`Usage:
  fleet vessel [vessel] flag <url> [--push]
  fleet vessel [vessel] backlog [<args...>]
  fleet vessel [vessel] reanchor <new-target> [--name <new-name>]
  fleet vessel [vessel] transfer <target-manifest> [new-target]
  fleet vessel [vessel] commission
  fleet vessel [vessel] sail
  fleet vessel [vessel] anchor

Description:
  Manage vessel operations. Provide a vessel name or run from within a vessel
  berth to auto-detect it. This group of commands handles repo-specific
  meta-tasks like flagging remotes, managing local backlogs, or running
  lifecycle scripts (commission, sail, anchor).

Subcommands:
  flag         Set the vessel's remote URL
  backlog      Run backlog commands inside the vessel target
  reanchor     Move the vessel's target location within the fleet (optionally rename with --name)
  transfer     Transfer the vessel to another fleet manifest
  commission   Bootstrap the vessel (databases, vendors, assets)
  sail         Start the vessel and its dependencies
  anchor       Stop the vessel

Examples:
  fleet vessel ocean-app flag git@github.com:org/ocean-app.git --push
  fleet vessel ocean-app backlog tasks list --plain
  fleet vessel ocean-app reanchor apps/
  fleet vessel ocean-app reanchor apps/ --name ocean-service
  fleet vessel ocean-app commission
  fleet vessel ocean-app sail
  fleet vessel ocean-app anchor

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'vessel flag': {
      console.log(`Usage:
  fleet vessel [vessel] flag <url> [--push]

Description:
  Flag a vessel with its home-port remote URL, updating the local git origin
  and manifest entry.

Options:
  --push        Push the current branch to origin after updating
  -h, --help    Show this help message`);
      return true;
    }
    case 'vessel commission': {
      console.log(`Usage:
  fleet vessel [vessel] commission

Description:
  Commission a vessel for service. Runs the bootstrap script inside the
  vessel's target directory to initialize databases, install vendors,
  compile assets, and perform other one-time setup tasks.

  The default script is bin/bootstrap. Override at fleet or vessel level
  via the scripts.bootstrap manifest field.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'vessel sail': {
      console.log(`Usage:
  fleet vessel [vessel] sail

Description:
  Set a vessel sailing. Runs the start script inside the vessel's target
  directory to launch the application and its dependencies.

  The default script is bin/start. Override at fleet or vessel level
  via the scripts.start manifest field.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'vessel anchor': {
      console.log(`Usage:
  fleet vessel [vessel] anchor

Description:
  Drop anchor on a vessel. Runs the stop script inside the vessel's target
  directory to shut down the application and its dependencies.

  The default script is bin/stop. Override at fleet or vessel level
  via the scripts.stop manifest field.

Options:
  -h, --help    Show this help message`);
      return true;
    }
    case 'status': {
      console.log(`Usage:
  fleet status [options] [vessel|sub-fleet|path]

Description:
  Show branch and git status per vessel, focusing on repos that need attention.
  It provides a high-level overview of which vessels are adrift, ahead of
  origin, or have uncommitted changes across the entire fleet.

  Provide a vessel name, sub-fleet name, or manifest path (directory or .fleet.yml)
  to scope the report to that fleet and its descendants.

Options:
  -a, --all        Show every visible vessel/fleet, even if clean and in sync.
  --with-shadow    Include shadows; combine with --all to show clean shadows.
  -v, --verbose    Add target and remote lines for each vessel.
  --crew           Append crew muster state and logbook counts.
  --show-rebase    Include rebase guidance vs origin/main.
  --deep           Expand fleets into grouped vessel listings.
  -c, --colors     Force color output (default: auto).
  --backlog        Force backlog summaries under each vessel line.
  --no-backlog     Suppress backlog summaries even if FLEET_STATUS_BACKLOG=true.
  FLEET_STATUS_BACKLOG=true enables backlog sections by default; unset or false disables.
  -h, --help       Show this help message`);
      return true;
    }
    case 'update': {
      console.log(`Usage:
  fleet update [--align-flags] [--dry-run] [--yes]

Description:
  Fetch and rebase clean vessels onto their remote branch. This keeps your
  entire fleet in sync with upstream changes, automating the process of
  updating multiple repositories at once. With --align-flags, first align
  each vessel's local origin with the home-port remote in its manifest.

Options:
  --align-flags  Reflag mismatching local origins from manifest remotes before updating
  --dry-run      Preview flag alignment without changing remotes, fetching, or rebasing (requires --align-flags)
  -y, --yes      Align flags without an interactive confirmation (requires --align-flags)
  -h, --help     Show this help message`);
      return true;
    }
    case 'push': {
      console.log(`Usage:
  fleet push

Description:
  Fetch origin and push branches that are ahead of their tracking branch.
  This command streamlines the process of publishing local changes from
  multiple projects to their respective home ports.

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
  await loadEnvFiles(process.cwd());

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

  if (normalizedCommand === 'crew' && commandArgs.length === 0) {
    printCommandUsage('crew');
    return;
  }

  if (normalizedCommand === 'crew' && commandArgs.length > 0) {
    const crewSubcommand = commandArgs[0];
    if (!['init', 'muster'].includes(crewSubcommand) && !crewSubcommand.startsWith('-')) {
      console.error(`Unknown crew subcommand: ${crewSubcommand}`);
      printCommandUsage('crew');
      process.exitCode = 1;
      return;
    }
  }

  if (hasHelpFlag(commandArgs)) {
    let usageTopic = normalizedCommand;
    if (normalizedCommand === 'crew' && commandArgs[0] && !commandArgs[0].startsWith('-')) {
      usageTopic = `crew ${commandArgs[0]}`;
    } else if (normalizedCommand === 'vessel') {
      if (commandArgs.includes('flag')) usageTopic = 'vessel flag';
      else if (commandArgs.includes('commission')) usageTopic = 'vessel commission';
      else if (commandArgs.includes('sail')) usageTopic = 'vessel sail';
      else if (commandArgs.includes('anchor')) usageTopic = 'vessel anchor';
    }
    if (!printCommandUsage(usageTopic)) {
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
    if (
      error instanceof FleetConfigNotFoundError
      && normalizedCommand === 'flagship'
      && commandArgs.length === 1
      && commandArgs[0] === 'bearings'
    ) {
      // A standalone checkout outside any fleet is the legacy topology,
      // not an error: consumers apply their own legacy defaults.
      printFlagshipBearings([]);
      return;
    }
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

  async function finishMuster(postMuster, options) {
    if (!(await runPostMusterHook(postMuster, options))) {
      process.exitCode = 1;
    }
  }

  async function runMusterFromArgs(args) {
    let dryRun = false;
    let fitOut = false;
    let noColor = false;
    let noStow = false;
    let targetArg = null;

    for (const arg of args) {
      if (arg === '--dry-run') {
        dryRun = true;
      } else if (arg === '--fit-out') {
        fitOut = true;
      } else if (arg === '--no-stow') {
        noStow = true;
      } else if (arg === '--no-color') {
        noColor = true;
      } else if (!arg.startsWith('-') && targetArg === null) {
        targetArg = arg;
      } else {
        console.error(`Unknown option for muster: ${arg}`);
        process.exitCode = 1;
        return;
      }
    }

    await withMusterColors(!noColor, () =>
      musterVessels(vessels, {
        dryRun,
        fitOut,
        // Keep this run's rules out of the tree without editing the manifest.
        stowageOverride: noStow ? 'exclude' : null,
        scope: targetArg,
        fleetCrew: fleet.crew,
        manifestGraph: fleet.manifestGraph,
        rootManifestPath: fleet.manifestPath,
      }),
    );
    await finishMuster(fleet.postMuster, { dryRun });
  }

  switch (normalizedCommand) {
    case 'acquire': {
      let fleetPath = null;
      let fleetMode = false;
      let providedName = null;
      let providedDescription = null;
      let checkoutAfterAcquire = false;
      let musterAfterCheckout = false;
      let assumeYes = false;
      let launchMode = false;
      let launchProvider = null;
      let launchPrivate = null;
      let launchLocalOnly = false;
      let launchOrg = null;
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
        if (arg === '--checkout') {
          checkoutAfterAcquire = true;
          continue;
        }
        if (arg === '--muster') {
          musterAfterCheckout = true;
          continue;
        }
        if (arg === '-y' || arg === '--yes') {
          assumeYes = true;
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
        if (arg === '--description' || arg === '-d') {
          const next = commandArgs[i + 1];
          if (!next || next.startsWith('-')) {
            console.error('Missing description after --description');
            process.exitCode = 1;
            return;
          }
          providedDescription = next;
          i += 1;
          continue;
        }
        if (arg.startsWith('--description=') || arg.startsWith('-d=')) {
          providedDescription = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : null;
          if (!providedDescription) {
            console.error('Missing description after --description');
            process.exitCode = 1;
            return;
          }
          continue;
        }
        if (arg === '--launch') {
          launchMode = true;
          continue;
        }
        if (arg === '--provider' || arg === '-p') {
          const next = commandArgs[i + 1];
          if (!next || next.startsWith('-')) {
            console.error('Missing provider after --provider');
            process.exitCode = 1;
            return;
          }
          launchProvider = next;
          i += 1;
          continue;
        }
        if (arg.startsWith('--provider=') || arg.startsWith('-p=')) {
          launchProvider = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : null;
          if (!launchProvider) {
            console.error('Missing provider after --provider');
            process.exitCode = 1;
            return;
          }
          continue;
        }
        if (arg === '--private') {
          launchPrivate = true;
          continue;
        }
        if (arg === '--public') {
          launchPrivate = false;
          continue;
        }
        if (arg === '--local-only') {
          launchLocalOnly = true;
          continue;
        }
        if (arg === '--org' || arg === '-o') {
          const next = commandArgs[i + 1];
          if (!next || next.startsWith('-')) {
            console.error('Missing org after --org');
            process.exitCode = 1;
            return;
          }
          launchOrg = next;
          i += 1;
          continue;
        }
        if (arg.startsWith('--org=') || arg.startsWith('-o=')) {
          launchOrg = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : null;
          if (!launchOrg) {
            console.error('Missing org after --org');
            process.exitCode = 1;
            return;
          }
          continue;
        }
        if (arg.startsWith('-')) {
          console.error(`Unknown option: ${arg}`);
          process.exitCode = 1;
          return;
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

      if (musterAfterCheckout && !checkoutAfterAcquire) {
        console.error('The --muster flag requires --checkout when acquiring.');
        process.exitCode = 1;
        return;
      }

      const remoteArg = positional[0];
      let target = positional[1];
      const description = providedDescription;

      let effectiveProvider = null;
      if (!launchLocalOnly) {
        effectiveProvider = launchProvider || process.env.FLEET_DEFAULT_PROVIDER || null;
      }
      let effectivePrivate = launchPrivate;
      if (effectivePrivate === null && process.env.FLEET_DEFAULT_VISIBILITY) {
        effectivePrivate = process.env.FLEET_DEFAULT_VISIBILITY === 'private';
      }
      const defaultBranch = process.env.FLEET_DEFAULT_BRANCH || 'main';

      let launchName = null;
      let launchTarget = null;
      let effectiveRemote = remoteArg;
      if (launchMode) {
        launchName = remoteArg;
        launchTarget = target;
        target = null;
        effectiveRemote = null;
      }

      if (!effectiveRemote && !launchMode && !fleetMode) {
        console.error('Remote URL or path required: fleet acquire <remote|path> [target] [--name <name>] [--description <text>]');
        process.exitCode = 1;
        return;
      }

      try {
        const existingNames = new Set(vessels.map((vessel) => vessel.name));

        await acquireVessel({
          manifestPath: fleet.manifestPath,
          existingVessels: vessels,
          remote: effectiveRemote,
          target,
          name: launchMode ? launchName : providedName,
          description,
          fleetPath,
          launch: launchMode ? {
            provider: effectiveProvider,
            org: launchOrg,
            private: effectivePrivate,
            defaultBranch,
            target: launchTarget,
          } : null,
          assumeYes,
        });

        if (checkoutAfterAcquire) {
          const updatedFleet = await loadFleetConfig({ cwd: process.cwd() });
          const newlyAcquired = updatedFleet.vessels.filter((vessel) => !existingNames.has(vessel.name));

          if (newlyAcquired.length === 0) {
            console.log('[skip] acquire: no newly added vessels to checkout');
          } else {
            const mustered = await checkoutVessels(newlyAcquired, {
              muster: musterAfterCheckout,
              fleetCrew: updatedFleet.crew,
            });
            if (mustered > 0) {
              await finishMuster(updatedFleet.postMuster);
            }
          }
        }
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
      let musterAfterCheckout = false;
      for (const arg of commandArgs) {
        if (arg === '--muster') {
          musterAfterCheckout = true;
          continue;
        }

        console.error(`Unknown option for checkout: ${arg}`);
        process.exitCode = 1;
        return;
      }

      const mustered = await checkoutVessels(vessels, {
        muster: musterAfterCheckout,
        fleetCrew: fleet.crew,
      });
      if (mustered > 0) {
        await finishMuster(fleet.postMuster);
      }
      break;
    }
    case 'muster': {
      await runMusterFromArgs(commandArgs);
      break;
    }
    case 'ensign': {
      if (commandArgs.length > 0) {
        console.error('Usage: fleet ensign');
        process.exitCode = 1;
        break;
      }
      if (fleet.ensign === null) {
        console.error(
          `This fleet declares no ensign. Add a top-level value to ${fleet.manifestPath}:\n\n`
          + '  ensign: my-fleet\n\n'
          + 'An ensign must be a lowercase slug, for example "bh".',
        );
        process.exitCode = 1;
        break;
      }
      console.log(fleet.ensign);
      break;
    }
    case 'crew': {
      const crewSubcommand = commandArgs[0];
      const crewArgs = commandArgs.slice(1);

      if (crewSubcommand === 'muster') {
        await runMusterFromArgs(crewArgs);
        break;
      }

      if (crewSubcommand === 'init') {
        let name = null;
        let target = null;

        for (let i = 0; i < crewArgs.length; i += 1) {
          const arg = crewArgs[i];
          if (arg === '--name') {
            const next = crewArgs[i + 1];
            if (!next || next.startsWith('-')) {
              console.error('Missing value after --name');
              process.exitCode = 1;
              return;
            }
            name = next;
            i += 1;
            continue;
          }

          if (arg.startsWith('--name=')) {
            const value = arg.slice('--name='.length);
            if (!value) {
              console.error('Missing value after --name');
              process.exitCode = 1;
              return;
            }
            name = value;
            continue;
          }

          if (arg === '--target') {
            const next = crewArgs[i + 1];
            if (!next || next.startsWith('-')) {
              console.error('Missing value after --target');
              process.exitCode = 1;
              return;
            }
            target = next;
            i += 1;
            continue;
          }

          if (arg.startsWith('--target=')) {
            const value = arg.slice('--target='.length);
            if (!value) {
              console.error('Missing value after --target');
              process.exitCode = 1;
              return;
            }
            target = value;
            continue;
          }

          console.error(`Unknown option for crew init: ${arg}`);
          process.exitCode = 1;
          return;
        }

        try {
          await crewInit({
            manifestPath: fleet.manifestPath,
            vessels,
            name,
            target,
          });
        } catch (error) {
          console.error(error.message ?? error);
          process.exitCode = 1;
        }
        break;
      }

      console.error(`Unknown crew subcommand: ${crewSubcommand ?? '(none)'}`);
      printCommandUsage('crew');
      process.exitCode = 1;
      break;
    }
    case 'flagship': {
      if (commandArgs.length !== 1 || commandArgs[0] !== 'bearings') {
        if (hasHelpFlag(commandArgs)) {
          console.log('Usage: fleet flagship bearings');
        } else {
          console.error('Usage: fleet flagship bearings');
          process.exitCode = 1;
        }
        break;
      }
      try {
        printFlagshipBearings(vessels);
      } catch (error) {
        console.error(error.message ?? error);
        process.exitCode = 1;
      }
      break;
    }
    case 'logbooks': {
      if (commandArgs[0] === 'search') {
        const pattern = commandArgs[1];
        const scopeArg = commandArgs[2] ?? null;

        if (!pattern || commandArgs.length > 3) {
          console.error('Usage: fleet logbooks search <pattern> [vessel|sub-fleet|path]');
          process.exitCode = 1;
          return;
        }

        await searchLogbooks(vessels, pattern, {
          scope: scopeArg,
          fleetCrew: fleet.crew,
          manifestGraph: fleet.manifestGraph,
          rootManifestPath: fleet.manifestPath,
        });
        break;
      }

      if (commandArgs.length > 1) {
        console.error('Usage: fleet logbooks [vessel|sub-fleet|path]');
        process.exitCode = 1;
        return;
      }

      await listLogbooks(vessels, {
        scope: commandArgs[0] ?? null,
        fleetCrew: fleet.crew,
        manifestGraph: fleet.manifestGraph,
        rootManifestPath: fleet.manifestPath,
      });
      break;
    }
    case 'status': {
      const statusArgs = commandArgs;
      let showAll = false;
      let showRebase = false;
      let verbose = false;
      let deep = false;
      let forceColors = false;
      let showCrew = false;
      let withShadow = false;
      let targetArg = null;
      let backlogFlag = null;

      for (const arg of statusArgs) {
        if (arg === '-a' || arg === '--all') {
          showAll = true;
        } else if (arg === '-v' || arg === '--verbose') {
          verbose = true;
        } else if (arg === '-c' || arg === '--colors') {
          forceColors = true;
        } else if (arg === '--show-rebase') {
          showRebase = true;
        } else if (arg === '--crew') {
          showCrew = true;
        } else if (arg === '--with-shadow') {
          withShadow = true;
        } else if (arg === '--deep') {
          deep = true;
        } else if (arg === '--backlog') {
          if (backlogFlag === false) {
            console.error('Do not mix --backlog with --no-backlog.');
            process.exitCode = 1;
            return;
          }
          backlogFlag = true;
        } else if (arg === '--no-backlog') {
          if (backlogFlag === true) {
            console.error('Do not mix --backlog with --no-backlog.');
            process.exitCode = 1;
            return;
          }
          backlogFlag = false;
        } else if (!arg.startsWith('-') && targetArg === null) {
          targetArg = arg;
        } else {
          console.error(`Unknown option for status: ${arg}`);
          process.exitCode = 1;
          return;
        }
      }

      const envPref = process.env.FLEET_STATUS_BACKLOG ?? '';
      const envBacklog = typeof envPref === 'string' && envPref.toLowerCase() === 'true';
      const backlogEnabled = backlogFlag ?? envBacklog;
      const backlogShowSections = backlogFlag === false ? false : backlogFlag === true ? true : backlogEnabled;
      const backlogMode = backlogFlag === true ? 'force' : backlogFlag === false ? 'disabled' : backlogEnabled ? 'auto' : 'disabled';
      const ttlHours = parseCacheTtl(process.env.FLEET_BACKLOG_CACHE_TTL);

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
        verbose,
        deep,
        forceColors,
        showCrew,
        withShadow,
        fleetCrew: statusFleet.crew,
        rootManifestPath: statusFleet.manifestPath,
        manifestGraph: statusFleet.manifestGraph,
        targetArg,
        backlog: {
          showSections: backlogShowSections,
          mode: backlogMode,
          ttlHours,
        },
      });
      break;
    }
    case 'update': {
      let alignFlags = false;
      let dryRun = false;
      let yes = false;

      for (const arg of commandArgs) {
        if (arg === '--align-flags') {
          alignFlags = true;
        } else if (arg === '--dry-run') {
          dryRun = true;
        } else if (arg === '-y' || arg === '--yes') {
          yes = true;
        } else {
          console.error(`Unknown option for update: ${arg}`);
          process.exitCode = 1;
          return;
        }
      }

      if (!alignFlags && (dryRun || yes)) {
        console.error('--dry-run and --yes require --align-flags.');
        process.exitCode = 1;
        return;
      }

      const result = await updateVessels(vessels, {
        fleetCrew: fleet.crew,
        alignFlags,
        dryRun,
        yes,
      });
      if (result.exitCode) {
        process.exitCode = result.exitCode;
      }
      break;
    }
    case 'push': {
      await pushVessels(vessels);
      break;
    }
    case 'vessel': {
      const flagIndex = commandArgs.indexOf('flag');
      const backlogIndex = commandArgs.indexOf('backlog');
      const reanchorIndex = commandArgs.indexOf('reanchor');
      const transferIndex = commandArgs.indexOf('transfer');
      const commissionIndex = commandArgs.indexOf('commission');
      const sailIndex = commandArgs.indexOf('sail');
      const anchorIndex = commandArgs.indexOf('anchor');

      const hasFlag = flagIndex !== -1;
      const hasBacklog = backlogIndex !== -1;
      const hasReanchor = reanchorIndex !== -1;
      const hasTransfer = transferIndex !== -1;
      const hasCommission = commissionIndex !== -1;
      const hasSail = sailIndex !== -1;
      const hasAnchor = anchorIndex !== -1;

      const subcommandCount = [hasFlag, hasBacklog, hasReanchor, hasTransfer, hasCommission, hasSail, hasAnchor].filter(Boolean).length;

      if (subcommandCount === 0) {
        printCommandUsage('vessel');
        process.exitCode = 1;
        return;
      }

      if (subcommandCount > 1) {
        console.error('Use only one subcommand (flag, backlog, reanchor, transfer, commission, sail, or anchor) in a single vessel command.');
        process.exitCode = 1;
        return;
      }

      if (hasFlag) {
        const preArgs = commandArgs.slice(0, flagIndex);
        if (preArgs.length > 1) {
          console.error('Provide at most one vessel argument before the flag keyword.');
          process.exitCode = 1;
          return;
        }

        const vesselArg = preArgs[0] ?? null;
        const postArgs = commandArgs.slice(flagIndex + 1);
        const remoteUrl = postArgs.find((arg) => !arg.startsWith('-')) ?? null;
        const push = postArgs.includes('--push');
        const unknownFlagArg = postArgs.find((arg) => arg.startsWith('-') && arg !== '--push');

        if (unknownFlagArg) {
          console.error(`Unknown option for vessel flag: ${unknownFlagArg}`);
          process.exitCode = 1;
          return;
        }

        if (!remoteUrl) {
          console.error('Usage: fleet vessel [vessel] flag <url> [--push]');
          process.exitCode = 1;
          return;
        }

        try {
          await flagVessel({
            vessels,
            vesselArg,
            remoteUrl,
            push,
            cwd: process.cwd(),
            manifestPath: fleet.manifestPath,
          });
        } catch (error) {
          console.error(error.message ?? error);
          process.exitCode = 1;
        }
        break;
      }

      if (hasReanchor) {
        const preArgs = commandArgs.slice(0, reanchorIndex);
        if (preArgs.length > 1) {
          console.error('Provide at most one vessel argument before the reanchor keyword.');
          process.exitCode = 1;
          return;
        }

        const vesselArg = preArgs[0] ?? null;
        const postArgs = commandArgs.slice(reanchorIndex + 1);
        const positional = postArgs.filter((arg) => !arg.startsWith('-'));
        const nameIndex = postArgs.indexOf('--name');
        const newName = nameIndex !== -1 ? postArgs[nameIndex + 1] : null;

        if (positional.length < 1) {
          console.error('Usage: fleet vessel [vessel] reanchor <new-target> [--name <new-name>]');
          process.exitCode = 1;
          return;
        }

        if (newName && !postArgs[nameIndex + 1]) {
          console.error('Usage: fleet vessel [vessel] reanchor <new-target> --name <new-name>');
          process.exitCode = 1;
          return;
        }

        const newTarget = positional[0];

        if (!vesselArg) {
          console.error('Vessel name required. Provide it before reanchor or run from within a vessel directory.');
          process.exitCode = 1;
          return;
        }

        try {
          await reanchorVessel({
            manifestPath: fleet.manifestPath,
            vesselName: vesselArg,
            newTarget,
            newName,
          });
        } catch (error) {
          console.error(error.message ?? error);
          process.exitCode = 1;
        }
        break;
      }

      if (hasTransfer) {
        const preArgs = commandArgs.slice(0, transferIndex);
        if (preArgs.length > 1) {
          console.error('Provide at most one vessel argument before the transfer keyword.');
          process.exitCode = 1;
          return;
        }

        const vesselArg = preArgs[0] ?? null;
        const postArgs = commandArgs.slice(transferIndex + 1);
        const positional = postArgs.filter((arg) => !arg.startsWith('-'));

        if (positional.length < 1) {
          console.error('Usage: fleet vessel [vessel] transfer <target-manifest> [new-target]');
          process.exitCode = 1;
          return;
        }

        const targetManifestPath = path.resolve(positional[0]);
        const newTarget = positional[1] || null;

        if (!vesselArg) {
          console.error('Vessel name required. Provide it before transfer or run from within a vessel directory.');
          process.exitCode = 1;
          return;
        }

        try {
          await transferVessel({
            sourceManifestPath: fleet.manifestPath,
            vesselName: vesselArg,
            targetManifestPath,
            newTarget,
          });
        } catch (error) {
          console.error(error.message ?? error);
          process.exitCode = 1;
        }
        break;
      }

      async function runVesselScriptSubcommand(scriptIndex, scriptName) {
        const preArgs = commandArgs.slice(0, scriptIndex);
        if (preArgs.length > 1) {
          console.error(`Provide at most one vessel argument before the ${scriptName} keyword.`);
          process.exitCode = 1;
          return;
        }
        const vesselArg = preArgs[0] ?? null;
        try {
          const { exitCode } = await runVesselScript({ vessels, vesselArg, scriptName, cwd: process.cwd() });
          if (exitCode && exitCode !== 0) {
            process.exitCode = exitCode;
          }
        } catch (error) {
          console.error(error.message ?? error);
          process.exitCode = 1;
        }
      }

      if (hasCommission) {
        await runVesselScriptSubcommand(commissionIndex, 'bootstrap');
        break;
      }

      if (hasSail) {
        await runVesselScriptSubcommand(sailIndex, 'start');
        break;
      }

      if (hasAnchor) {
        await runVesselScriptSubcommand(anchorIndex, 'stop');
        break;
      }

      const backlogIndex2 = commandArgs.indexOf('backlog');
      const preArgs = commandArgs.slice(0, backlogIndex2);
      if (preArgs.length > 1) {
        console.error('Provide at most one vessel argument before the backlog keyword.');
        process.exitCode = 1;
        return;
      }
      const vesselArg = preArgs[0] ?? null;
      const backlogArgs = commandArgs.slice(backlogIndex2 + 1);

      try {
        const { exitCode } = await runVesselBacklog({ vessels, vesselArg, backlogArgs, cwd: process.cwd() });
        if (exitCode && exitCode !== 0) {
          process.exitCode = exitCode;
        }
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
