import { access } from 'node:fs/promises';
import path from 'node:path';
import { constants } from 'node:fs';
import { detectVesselFromCwd } from '../lib/vessel-context.js';
import {
  FREIGHT_FILENAME,
  TaskState,
  appendTask,
  ensureFreightFile,
  loadFreightFile,
  removeTask,
  updateTaskState,
  writeFreightFile,
} from '../lib/freight-file.js';

function createStyles() {
  const disabled = !process.stdout.isTTY || 'NO_COLOR' in process.env;
  const wrap = (open, close = 39) => (text) => {
    if (disabled) return text;
    return `\u001b[${open}m${text}\u001b[${close}m`;
  };

  return {
    bold: wrap(1, 22),
    green: wrap(32),
    yellow: wrap(33),
    blue: wrap(34),
    cyan: wrap(36),
    gray: wrap(90),
    red: wrap(31),
  };
}

function formatAvailableVessels(vessels) {
  const names = (vessels ?? []).map((v) => v.name).filter(Boolean);
  return names.length > 0 ? `Available vessels: ${names.join(', ')}` : 'No vessels configured.';
}

async function resolveVessel({ vessels, cwd, vesselName, allowAuto = true }) {
  if (vesselName) {
    const found = (vessels ?? []).find((v) => v.name === vesselName);
    if (!found) {
      throw new Error(`Vessel '${vesselName}' not found in fleet. ${formatAvailableVessels(vessels)}`);
    }
    return found;
  }

  if (allowAuto) {
    const detected = await detectVesselFromCwd({ vessels, cwd });
    if (detected) return detected;
  }

  throw new Error(
    `Not in a vessel directory. Please specify <vessel> or run from a vessel directory.\n${formatAvailableVessels(vessels)}`,
  );
}

async function ensureVesselTargetExists(vessel) {
  try {
    await access(vessel.target, constants.F_OK);
  } catch {
    throw new Error(`Vessel target directory missing: ${vessel.target}`);
  }
}

function formatStateSymbol(state, styles) {
  switch (state) {
    case TaskState.IN_PROGRESS:
      return styles.yellow('[~]');
    case TaskState.DONE:
      return styles.green('[x]');
    default:
      return styles.blue('[ ]');
  }
}

function plainStateMarker(state) {
  if (state === TaskState.IN_PROGRESS) return '[~]';
  if (state === TaskState.DONE) return '[x]';
  return '[ ]';
}

function taskChoiceLabel(task) {
  const marker = plainStateMarker(task.state);
  const text = task.text ?? '';
  return `${task.lineNumber}: ${marker} ${text}`;
}

function summarizeCounts(tasks = []) {
  const counts = { open: 0, inProgress: 0, done: 0, total: 0 };
  for (const task of tasks) {
    if (task.state === TaskState.DONE) counts.done += 1;
    else if (task.state === TaskState.IN_PROGRESS) counts.inProgress += 1;
    else counts.open += 1;
    counts.total += 1;
  }
  return counts;
}

function formatTaskLine(task, styles) {
  const line = String(task.lineNumber).padStart(3, ' ');
  const symbol = formatStateSymbol(task.state, styles);
  const text = task.text?.trim() ?? '';
  return `${line} ${symbol} ${text}`;
}

async function loadFreightForVessel(vessel) {
  const freightPath = path.join(vessel.target, FREIGHT_FILENAME);
  const data = await loadFreightFile(freightPath);
  return { freightPath, data };
}

function formatVesselTasks({ vessel, data, styles, indent = '' }) {
  const header = `${indent}${styles.bold(vessel.name)}`;
  if (!data.exists || data.tasks.length === 0) {
    return [`${header}: ${styles.gray('No freight')}`, ''];
  }
  const lines = [`${header}`];
  data.tasks.sort((a, b) => a.lineNumber - b.lineNumber);
  for (const task of data.tasks) {
    lines.push(`${indent}  ${formatTaskLine(task, styles)}`);
  }
  lines.push('');
  return lines;
}

function makeManifestLabel(manifestPath, { cwd, styles, sourceName }) {
  if (sourceName) {
    return styles.bold(sourceName);
  }
  const relative = path.relative(cwd, manifestPath);
  const label = relative && !relative.startsWith('..') ? relative : manifestPath;
  return styles.bold(label);
}

async function selectTaskFromMatches(matches, { promptModule, query }) {
  if (matches.length === 1) {
    return matches[0];
  }

  const loader = promptModule ?? (async () => import('enquirer'));
  const mod = await loader();
  const AutoComplete = mod.AutoComplete ?? mod.default?.AutoComplete;
  if (!AutoComplete) {
    throw new Error('Interactive selection requires enquirer');
  }

  const prompt = new AutoComplete({
    name: 'task',
    message: matches.length === 0 ? 'No matching tasks' : 'Select a task',
    choices: matches.map((task) => ({
      name: `${task.lineNumber}`,
      value: task.lineNumber,
      message: taskChoiceLabel(task),
    })),
  });

  try {
    const answer = await prompt.run();
    return matches.find((task) => task.lineNumber === Number(answer));
  } catch (error) {
    if (error === '' || error?.message === 'canceled') {
      throw new Error('Selection cancelled');
    }
    throw error;
  }
}

async function resolveTaskById({ tasks, id, promptModule }) {
  if (/^[0-9]+$/.test(id)) {
    const lineNumber = Number(id);
    const found = tasks.find((task) => task.lineNumber === lineNumber);
    if (!found) {
      throw new Error(`Task ID ${lineNumber} not found`);
    }
    return found;
  }

  const query = id.toLowerCase();
  const matches = tasks.filter((task) => task.text?.toLowerCase().includes(query));

  if (matches.length === 0) {
    throw new Error(`No tasks matching '${id}'`);
  }

  return selectTaskFromMatches(matches, { promptModule, query });
}

export async function freightLoad({ vessels, vesselArg, taskText, cwd = process.cwd(), output = console }) {
  if (!taskText || !taskText.trim()) {
    throw new Error('Task description is required: fleet freight:load [vessel] <task>');
  }

  const vessel = await resolveVessel({ vessels, cwd, vesselName: vesselArg });
  await ensureVesselTargetExists(vessel);
  const freightPath = path.join(vessel.target, FREIGHT_FILENAME);

  const { lines, stats } = await ensureFreightFile({ freightPath });
  const appended = appendTask(lines, taskText);
  await writeFreightFile(freightPath, appended.lines, { stats });

  output.log(`Loaded freight onto ${vessel.name} at line ${appended.lineNumber}: ${taskText.trim()}`);
}

export async function freightShow({
  vessels,
  vesselArg,
  showAll = false,
  deep = false,
  rootManifestPath,
  manifestGraph,
  cwd = process.cwd(),
  output = console,
}) {
  const styles = createStyles();
  const targets = showAll ? vessels : [await resolveVessel({ vessels, cwd, vesselName: vesselArg })];

  if (!showAll) {
    for (const vessel of targets) {
      await ensureVesselTargetExists(vessel);
      const { freightPath, data } = await loadFreightForVessel(vessel);
      const header = styles.bold(`~ ${vessel.name} (${freightPath})`);
      output.log(header);

      if (!data.exists || data.tasks.length === 0) {
        output.log(styles.gray('  No freight'));
        output.log('');
        continue;
      }

      data.tasks.sort((a, b) => a.lineNumber - b.lineNumber);
      for (const task of data.tasks) {
        output.log(`  ${formatTaskLine(task, styles)}`);
      }
      output.log('');
    }
    return;
  }

  // showAll path with manifest-aware nesting
  const depthIndex = buildManifestDepthIndex(manifestGraph, rootManifestPath);
  const groups = new Map();
  for (const vessel of targets) {
    if (!groups.has(vessel.source)) groups.set(vessel.source, []);
    groups.get(vessel.source).push(vessel);
  }

  const sortedManifests = Array.from(groups.keys()).sort((a, b) => {
    const da = depthIndex.get(path.resolve(a)) ?? 0;
    const db = depthIndex.get(path.resolve(b)) ?? 0;
    if (da !== db) return da - db;
    return a.localeCompare(b);
  });

  for (const manifest of sortedManifests) {
    const depth = depthIndex.get(path.resolve(manifest)) ?? 0;
    const vesselsForManifest = groups.get(manifest).sort((a, b) => a.name.localeCompare(b.name));
    const indent = depth === 0 ? '' : '  ';
    if (depth > 0) {
      const label = makeManifestLabel(manifest, { cwd, styles, sourceName: vesselsForManifest[0]?.sourceName });
      output.log(`${label}:`);
      if (depth >= 2 && !deep) {
        output.log(`${indent}${styles.gray('Use --deep to expand this sub-fleet')}`);
        output.log('');
        continue;
      }
    }

    for (const vessel of vesselsForManifest) {
      await ensureVesselTargetExists(vessel);
      const { data } = await loadFreightForVessel(vessel);
      const lines = formatVesselTasks({ vessel, data, styles, indent });
      for (const line of lines) {
        if (line === '' && indent === '') {
          output.log('');
        } else if (line !== '') {
          output.log(line);
        } else {
          output.log('');
        }
      }
    }
  }
}

async function collectFreightEntries(vessels) {
  const entries = [];
  for (const vessel of vessels) {
    try {
      await access(vessel.target, constants.F_OK);
    } catch {
      entries.push({ vessel, status: 'missing-target' });
      continue;
    }

    const { data } = await loadFreightForVessel(vessel);
    if (!data.exists || data.tasks.length === 0) {
      entries.push({ vessel, status: 'no-freight', counts: summarizeCounts([]) });
      continue;
    }

    entries.push({ vessel, status: 'ok', counts: summarizeCounts(data.tasks) });
  }
  return entries;
}

function formatPerVessel(entry, styles, { indent = '' } = {}) {
  const name = styles.bold(entry.vessel.name);
  if (entry.status === 'missing-target') return `${indent}${name}: ${styles.red ? styles.red('target missing') : 'target missing'}`;
  if (entry.status === 'no-freight') return `${indent}${name}: ${styles.gray('no freight')}`;
  const { open, inProgress, done } = entry.counts ?? { open: 0, inProgress: 0, done: 0 };
  const parts = [];
  if (open) parts.push(`${styles.yellow(open)} open`);
  if (inProgress) parts.push(`${styles.cyan(inProgress)} in-progress`);
  if (done) parts.push(`${styles.green(done)} done`);
  if (parts.length === 0) parts.push(styles.gray('no freight'));
  return `${indent}${name}: ${parts.join(', ')}`;
}

function buildManifestDepthIndex(manifestGraph, rootManifestPath) {
  const index = new Map();
  if (!manifestGraph || !rootManifestPath) {
    if (rootManifestPath) {
      index.set(path.resolve(rootManifestPath), 0);
    }
    return index;
  }
  const queue = [{ path: path.resolve(rootManifestPath), depth: 0 }];
  while (queue.length > 0) {
    const { path: current, depth } = queue.shift();
    if (index.has(current)) continue;
    index.set(current, depth);
    const children = manifestGraph.get(current) || [];
    for (const child of children) {
      queue.push({ path: path.resolve(child), depth: depth + 1 });
    }
  }
  return index;
}

function formatFreightLines({
  entries,
  styles,
  deep,
  cwd,
  rootManifestPath,
  depthIndex = new Map(),
}) {
  const groups = new Map();
  for (const entry of entries) {
    const manifest = entry.vessel.source || '<unknown>';
    if (!groups.has(manifest)) groups.set(manifest, []);
    groups.get(manifest).push(entry);
  }

  const lines = [];

  for (const [manifestPath, manifestEntries] of groups.entries()) {
    const label = makeManifestLabel(manifestPath, {
      cwd,
      styles,
      sourceName: manifestEntries[0]?.vessel.sourceName,
    });

    const depth = depthIndex.get(path.resolve(manifestPath));
    const isRoot =
      depth === 0 ||
      (rootManifestPath && path.resolve(manifestPath) === path.resolve(rootManifestPath)) ||
      (!rootManifestPath && depth === undefined);
    const aggregate = !deep && depth !== undefined && depth >= 1;

    let open = 0;
    let inProgress = 0;
    let done = 0;
    let missing = 0;
    let empty = 0;
    for (const entry of manifestEntries) {
      if (entry.status === 'missing-target') {
        missing += 1;
        continue;
      }
      if (entry.status === 'no-freight') {
        empty += 1;
      }
      if (entry.counts) {
        open += entry.counts.open;
        inProgress += entry.counts.inProgress;
        done += entry.counts.done;
      }
    }
    const parts = [];
    if (open) parts.push(`${styles.yellow(open)} open`);
    if (inProgress) parts.push(`${styles.cyan(inProgress)} in-progress`);
    if (done) parts.push(`${styles.green(done)} done`);
    if (empty) parts.push(`${styles.gray(`${empty} empty`)}`);
    if (missing) parts.push(styles.red(`${missing} missing target`));
    if (parts.length === 0) parts.push(styles.gray('no freight'));
    if (isRoot) {
      const sorted = manifestEntries.slice().sort((a, b) => a.vessel.name.localeCompare(b.vessel.name));
      for (const entry of sorted) {
        lines.push(formatPerVessel(entry, styles));
      }
      continue;
    }

    lines.push(`${label}: ${parts.join(', ')}`);

    if (deep) {
      const sorted = manifestEntries.slice().sort((a, b) => a.vessel.name.localeCompare(b.vessel.name));
      for (const entry of sorted) {
        lines.push(formatPerVessel(entry, styles, { indent: '  ' }));
      }
    }
  }

  return lines;
}

export async function freightStatus({
  vessels,
  cwd = process.cwd(),
  deep = false,
  rootManifestPath,
  manifestGraph,
  output = console,
}) {
  const styles = createStyles();

  const depthIndex = buildManifestDepthIndex(manifestGraph, rootManifestPath);
  const entries = await collectFreightEntries(vessels);
  const lines = formatFreightLines({
    entries,
    styles,
    deep,
    cwd,
    rootManifestPath,
    depthIndex,
  });
  for (const line of lines) {
    output.log(line);
  }
}

async function updateTaskStateForVessel({
  vessels,
  vesselArg,
  idArg,
  nextState,
  cwd = process.cwd(),
  promptModule,
  output = console,
}) {
  const vessel = await resolveVessel({ vessels, cwd, vesselName: vesselArg });
  await ensureVesselTargetExists(vessel);

  const { freightPath, data } = await loadFreightForVessel(vessel);
  if (!data.exists || data.tasks.length === 0) {
    throw new Error(`No freight found for ${vessel.name}`);
  }

  const target = await resolveTaskById({ tasks: data.tasks, id: idArg, promptModule });
  const updated = updateTaskState(data.lines, target.lineNumber, nextState);
  if (!updated.updated) {
    throw new Error(`Task ID ${idArg} not found`);
  }

  await writeFreightFile(freightPath, updated.lines, { stats: data.stats });
  output.log(
    `Updated ${vessel.name} task ${updated.updated.lineNumber} to ${formatStateSymbol(nextState, createStyles())} ${updated.updated.text}`,
  );
}

export async function freightProgress(options) {
  await updateTaskStateForVessel({ ...options, nextState: TaskState.IN_PROGRESS });
}

export async function freightDone(options) {
  await updateTaskStateForVessel({ ...options, nextState: TaskState.DONE });
}

export async function freightUnload({
  vessels,
  vesselArg,
  idArg,
  force = false,
  cwd = process.cwd(),
  promptModule,
  output = console,
}) {
  const vessel = await resolveVessel({ vessels, cwd, vesselName: vesselArg });
  await ensureVesselTargetExists(vessel);

  const { freightPath, data } = await loadFreightForVessel(vessel);
  if (!data.exists || data.tasks.length === 0) {
    throw new Error(`No freight found for ${vessel.name}`);
  }

  const target = await resolveTaskById({ tasks: data.tasks, id: idArg, promptModule });

  if (!force) {
    const loader = promptModule ?? (async () => import('enquirer'));
    const mod = await loader();
    const Confirm = mod.Confirm ?? mod.default?.Confirm;
    if (!Confirm) {
      throw new Error('Interactive confirmation requires enquirer');
    }

    const prompt = new Confirm({
      name: 'confirm',
      message: `Unload task ${target.lineNumber}: ${target.text}?`,
      initial: false,
    });

    const confirmed = await prompt.run();
    if (!confirmed) {
      output.log('Unload cancelled.');
      return;
    }
  }

  const result = removeTask(data.lines, target.lineNumber);
  if (!result.removed) {
    throw new Error(`Task ID ${idArg} not found`);
  }

  await writeFreightFile(freightPath, result.lines, { stats: data.stats });
  output.log(`Unloaded task ${target.lineNumber} from ${vessel.name}: ${target.text}`);
}

export async function freightInteractive({
  vessels,
  vesselArg,
  cwd = process.cwd(),
  promptModule,
  output = console,
}) {
  const loader = promptModule ?? (async () => import('enquirer'));
  const mod = await loader();
  const Select = mod.Select ?? mod.default?.Select;
  const AutoComplete = mod.AutoComplete ?? mod.default?.AutoComplete;
  const Confirm = mod.Confirm ?? mod.default?.Confirm;
  if (!Select || !AutoComplete) {
    throw new Error('Interactive freight mode requires enquirer');
  }

  let vessel = null;
  if (vesselArg) {
    vessel = await resolveVessel({ vessels, cwd, vesselName: vesselArg, allowAuto: false });
  } else {
    vessel = await detectVesselFromCwd({ vessels, cwd });
  }

  if (!vessel) {
    const chooser = new Select({
      name: 'vessel',
      message: 'Choose a vessel',
      choices: vessels.map((v) => ({ name: v.name, value: v.name })),
    });
    const selection = await chooser.run();
    vessel = vessels.find((v) => v.name === selection);
  }

  await ensureVesselTargetExists(vessel);
  const freightPath = path.join(vessel.target, FREIGHT_FILENAME);

  const styles = createStyles();

  async function refresh() {
    const { data } = await loadFreightForVessel(vessel);
    output.log(styles.bold(`\n~ ${vessel.name}`));
    if (!data.exists || data.tasks.length === 0) {
      output.log(styles.gray('  No freight'));
      return { data };
    }
    data.tasks.sort((a, b) => a.lineNumber - b.lineNumber);
    for (const task of data.tasks) {
      output.log(`  ${formatTaskLine(task, styles)}`);
    }
    return { data };
  }

  while (true) {
    const { data } = await refresh();

    const actionPrompt = new Select({
      name: 'action',
      message: 'Choose an action',
      choices: [
        { name: 'progress', message: 'Mark in-progress' },
        { name: 'done', message: 'Mark done' },
        { name: 'unload', message: 'Unload task' },
        { name: 'quit', message: 'Quit' },
      ],
    });

    let action;
    try {
      action = await actionPrompt.run();
    } catch (error) {
      if (error === '' || error?.message === 'canceled') {
        output.log('Exited freight interactive mode.');
        return;
      }
      throw error;
    }

    if (action === 'quit') {
      output.log('All lines secure. Exiting freight.');
      return;
    }

    if (!data.tasks.length) {
      output.log('No freight to update.');
      continue;
    }

    const choicePrompt = new AutoComplete({
      name: 'task',
      message: 'Select a task',
      choices: data.tasks.map((task) => ({
        name: `${task.lineNumber}`,
        value: task.lineNumber,
        message: taskChoiceLabel(task),
      })),
    });

    let selectedLine;
    try {
      selectedLine = await choicePrompt.run();
    } catch (error) {
      if (error === '' || error?.message === 'canceled') {
        output.log('Action cancelled.');
        continue;
      }
      throw error;
    }

    const lineNumber = Number(selectedLine);
    let linesToWrite = data.lines;
    let changed = false;

    if (action === 'progress') {
      const result = updateTaskState(linesToWrite, lineNumber, TaskState.IN_PROGRESS);
      if (!result.updated) {
        output.log(`Task ${lineNumber} not found.`);
        continue;
      }
      linesToWrite = result.lines;
      changed = true;
      output.log(`Task ${lineNumber} marked in-progress.`);
    } else if (action === 'done') {
      const result = updateTaskState(linesToWrite, lineNumber, TaskState.DONE);
      if (!result.updated) {
        output.log(`Task ${lineNumber} not found.`);
        continue;
      }
      linesToWrite = result.lines;
      changed = true;
      output.log(`Task ${lineNumber} marked done.`);
    } else if (action === 'unload') {
      if (Confirm) {
        const confirmPrompt = new Confirm({
          name: 'confirm',
          message: `Unload task ${lineNumber}?`,
          initial: false,
        });
        const confirmed = await confirmPrompt.run();
        if (!confirmed) {
          output.log('Unload cancelled.');
          continue;
        }
      }
      const result = removeTask(linesToWrite, lineNumber);
      if (!result.removed) {
        output.log(`Task ${lineNumber} not found.`);
        continue;
      }
      linesToWrite = result.lines;
      changed = true;
      output.log(`Task ${lineNumber} unloaded.`);
    }

    if (changed) {
      await writeFreightFile(freightPath, linesToWrite, { stats: data.stats });
    }
  }
}
