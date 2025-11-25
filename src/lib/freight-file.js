import { readFile, writeFile, stat, rename, chmod, chown } from 'node:fs/promises';
import path from 'node:path';

export const FREIGHT_FILENAME = 'FREIGHT.md';
export const TaskState = {
  OPEN: 'open',
  IN_PROGRESS: 'in-progress',
  DONE: 'done',
};

const stateToMarker = {
  [TaskState.OPEN]: ' ',
  [TaskState.IN_PROGRESS]: '~',
  [TaskState.DONE]: 'x',
};

const markerToState = {
  ' ': TaskState.OPEN,
  '~': TaskState.IN_PROGRESS,
  x: TaskState.DONE,
  X: TaskState.DONE,
};

const TASK_PATTERN = /^(\s*-\s*\[)( |~|x|X)(\]\s*)(.*)$/;

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, '\n');
}

export function parseFreight(content) {
  const normalized = normalizeNewlines(content ?? '');
  const parts = normalized.split('\n');
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }

  const lines = [];
  const tasks = [];

  parts.forEach((raw, index) => {
    const match = raw.match(TASK_PATTERN);
    if (match) {
      const marker = match[2];
      const state = markerToState[marker] ?? TaskState.OPEN;
      const text = match[4] ?? '';
      const lineNumber = index + 1;
      lines.push({
        raw,
        kind: 'task',
        state,
        text,
      });
      tasks.push({ lineNumber, state, text, raw });
    } else {
      lines.push({ raw, kind: 'other' });
    }
  });

  return { lines, tasks };
}

export function serializeFreightLines(lines) {
  if (!lines || lines.length === 0) {
    return '';
  }
  const body = lines.map((line) => line.raw).join('\n');
  return body.endsWith('\n') ? body : `${body}\n`;
}

export async function loadFreightFile(freightPath) {
  try {
    const [content, fileStats] = await Promise.all([
      readFile(freightPath, 'utf8'),
      stat(freightPath),
    ]);
    const parsed = parseFreight(content);
    return { ...parsed, exists: true, stats: fileStats };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { lines: [], tasks: [], exists: false, stats: null };
    }
    throw error;
  }
}

export function appendTask(lines, taskText) {
  const text = String(taskText ?? '').trim();
  const raw = `- [ ] ${text}`;
  const newLine = { raw, kind: 'task', state: TaskState.OPEN, text };
  const updated = [...lines, newLine];
  return { lines: updated, lineNumber: updated.length };
}

export function updateTaskState(lines, lineNumber, nextState) {
  if (!stateToMarker[nextState]) {
    throw new Error(`Unknown task state: ${nextState}`);
  }

  const index = lineNumber - 1;
  if (index < 0 || index >= lines.length) {
    return { lines, updated: null };
  }
  const line = lines[index];
  if (!line || line.kind !== 'task') {
    return { lines, updated: null };
  }

  const marker = stateToMarker[nextState];
  const match = line.raw.match(TASK_PATTERN);
  const text = line.text ?? (match ? match[4] : '');
  const updatedRaw = match ? `${match[1]}${marker}${match[3]}${match[4] ?? ''}` : `- [${marker}] ${text}`;
  const updatedLine = {
    ...line,
    raw: updatedRaw,
    state: nextState,
    text,
  };
  const newLines = [...lines];
  newLines[index] = updatedLine;
  return { lines: newLines, updated: { lineNumber, state: nextState, text } };
}

export function removeTask(lines, lineNumber) {
  const index = lineNumber - 1;
  if (index < 0 || index >= lines.length) {
    return { lines, removed: null };
  }
  const line = lines[index];
  if (!line || line.kind !== 'task') {
    return { lines, removed: null };
  }

  const newLines = lines.slice(0, index).concat(lines.slice(index + 1));
  return { lines: newLines, removed: { lineNumber, text: line.text, state: line.state } };
}

export function ensureTemplateLines({ lines }) {
  if (lines.length > 0) {
    return lines;
  }

  return [];
}

export async function writeFreightFile(freightPath, lines, { stats } = {}) {
  const content = serializeFreightLines(lines);
  const dir = path.dirname(freightPath);
  const base = path.basename(freightPath);
  const tempPath = path.join(
    dir,
    `.freight-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`,
  );

  const mode = stats?.mode ?? 0o644;
  await writeFile(tempPath, content, { mode });

  if (stats) {
    try {
      await chmod(tempPath, stats.mode);
      await chown(tempPath, stats.uid, stats.gid);
    } catch {
      // Best-effort permission preservation; ignore when not permitted.
    }
  }

  await rename(tempPath, freightPath);

  try {
    await chmod(freightPath, mode);
  } catch {
    // ignore chmod errors
  }
}

export async function ensureFreightFile({ freightPath }) {
  const data = await loadFreightFile(freightPath);
  if (data.exists) {
    return data;
  }

  const lines = ensureTemplateLines({ lines: [] });
  await writeFreightFile(freightPath, lines);
  return { lines, tasks: [], exists: true, stats: await stat(freightPath) };
}
