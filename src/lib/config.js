import { access, readFile } from 'fs/promises';
import { constants } from 'fs';
import os from 'os';
import path from 'path';
import { parseSimpleYaml, SimpleYamlError } from './simple-yaml.js';

class FleetConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FleetConfigError';
  }
}

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export class FleetConfigLoader {
  constructor({ cwd = process.cwd() } = {}) {
    this.cwd = cwd;
    this.visited = new Set();
    this.boatMap = new Map();
  }

  async load() {
    const manifestPath = await this.resolveRootManifest();
    await this.collectFromManifest(manifestPath);
    return {
      manifestPath,
      boats: Array.from(this.boatMap.values()),
    };
  }

  async resolveRootManifest() {
    const manifestPath = await this.findManifestUpwards();
    if (manifestPath) {
      return manifestPath;
    }

    const homePath = path.join(os.homedir(), '.config', 'fleet', 'fleet.yml');
    if (await pathExists(homePath)) {
      return homePath;
    }

    throw new FleetConfigError(
      `No Fleet configuration found. Create .fleet.yml in this directory, any parent, or ${homePath}.`,
    );
  }

  async findManifestUpwards() {
    let currentDir = path.resolve(this.cwd);
    while (true) {
      const candidate = path.join(currentDir, '.fleet.yml');
      if (await pathExists(candidate)) {
        return candidate;
      }

      const parent = path.dirname(currentDir);
      if (parent === currentDir) {
        break;
      }
      currentDir = parent;
    }

    return null;
  }

  async collectFromManifest(manifestPath) {
    const resolved = path.resolve(manifestPath);

    if (this.visited.has(resolved)) {
      throw new FleetConfigError(`Include cycle detected involving ${resolved}`);
    }

    this.visited.add(resolved);

    if (!(await pathExists(resolved))) {
      throw new FleetConfigError(`Manifest file not found: ${resolved}`);
    }

    const rawContent = await readFile(resolved, 'utf8');
    let parsed = {};
    if (rawContent.trim()) {
      try {
        parsed = parseSimpleYaml(rawContent);
      } catch (error) {
        if (error instanceof SimpleYamlError) {
          throw new FleetConfigError(`Failed to parse ${resolved}: ${error.message}`);
        }
        throw error;
      }
    }

    const includes = Array.isArray(parsed?.includes) ? parsed.includes : [];
    for (const includePath of includes) {
      const childPath = this.resolveIncludePath(includePath, path.dirname(resolved));
      await this.collectFromManifest(childPath);
    }

    const boats = Array.isArray(parsed?.boats) ? parsed.boats : [];
    for (const boat of boats) {
      this.addBoat(boat, resolved);
    }
  }

  addBoat(boat, sourcePath) {
    if (typeof boat !== 'object' || boat === null) {
      throw new FleetConfigError(`Invalid boat entry in ${sourcePath}; expected an object.`);
    }

    const { name, remote, description, branch, target } = boat;

    if (!name || typeof name !== 'string') {
      throw new FleetConfigError(`Boat entry in ${sourcePath} is missing a valid name.`);
    }

    if (!remote || typeof remote !== 'string') {
      throw new FleetConfigError(
        `Boat "${name}" in ${sourcePath} is missing a valid remote git URL.`,
      );
    }

    if (!target || typeof target !== 'string') {
      throw new FleetConfigError(
        `Boat "${name}" in ${sourcePath} is missing a valid target directory.`,
      );
    }

    if (this.boatMap.has(name)) {
      const existing = this.boatMap.get(name);
      throw new FleetConfigError(
        `Duplicate boat name "${name}" found in ${sourcePath} (already defined in ${existing.source}).`,
      );
    }

    const resolvedTarget = this.resolveTargetPath(target, path.dirname(sourcePath));

    this.boatMap.set(name, {
      name,
      remote,
      description: typeof description === 'string' ? description : undefined,
      branch: branch && typeof branch === 'string' ? branch : 'main',
      target: resolvedTarget,
      source: sourcePath,
    });
  }

  resolveIncludePath(includeValue, baseDir) {
    if (typeof includeValue !== 'string') {
      throw new FleetConfigError(
        `Include entries must be string paths. Found ${typeof includeValue} in ${baseDir}.`,
      );
    }

    const expanded =
      includeValue.startsWith('~/') || includeValue === '~'
        ? path.join(os.homedir(), includeValue.slice(2))
        : includeValue;

    if (path.isAbsolute(expanded)) {
      return expanded;
    }

    return path.resolve(baseDir, expanded);
  }

  resolveTargetPath(targetValue, baseDir) {
    const trimmed = targetValue.trim();
    if (trimmed.length === 0) {
      throw new FleetConfigError('Target path must not be empty.');
    }

    let expanded = trimmed;
    if (expanded === '~') {
      expanded = os.homedir();
    } else if (expanded.startsWith('~/')) {
      expanded = path.join(os.homedir(), expanded.slice(2));
    }

    if (path.isAbsolute(expanded)) {
      return expanded;
    }

    return path.resolve(baseDir, expanded);
  }
}

export async function loadFleetConfig(options = {}) {
  const loader = new FleetConfigLoader(options);
  return loader.load();
}

export { FleetConfigError };
