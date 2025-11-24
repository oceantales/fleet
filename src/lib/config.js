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
    this.vesselMap = new Map();
    this.manifestNames = new Map();
    this.includeGraph = new Map();
  }

  async load() {
    const manifestPath = await this.resolveRootManifest();
    await this.collectFromManifest(manifestPath, null);
    const vessels = Array.from(this.vesselMap.values());
    return {
      manifestPath,
      vessels,
      boats: vessels, // legacy alias for backward compatibility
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

  async collectFromManifest(manifestPath, manifestLabel) {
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

    if (manifestLabel && !this.manifestNames.has(resolved)) {
      this.manifestNames.set(resolved, manifestLabel);
    }

    const includes = Array.isArray(parsed?.includes) ? parsed.includes : [];
    const childManifests = [];
    for (const includeEntry of includes) {
      const { includePath, includeName } = this.normalizeIncludeEntry(includeEntry, path.dirname(resolved));
      childManifests.push(includePath);
      await this.collectFromManifest(includePath, includeName);
    }
    this.includeGraph.set(resolved, childManifests);

    const vessels = this.extractVessels(parsed, resolved);
    for (const vessel of vessels) {
      this.addVessel(vessel, resolved);
    }
  }

  extractVessels(parsed, sourcePath) {
    const vessels = Array.isArray(parsed?.vessels) ? parsed.vessels : [];
    const boats = Array.isArray(parsed?.boats) ? parsed.boats : [];

    if (vessels.length > 0 && boats.length > 0) {
      throw new FleetConfigError(
        `Manifest ${sourcePath} must not mix "vessels" and legacy "boats" arrays. Use one or the other.`,
      );
    }

    return vessels.length > 0 ? vessels : boats;
  }

  addVessel(vessel, sourcePath) {
    if (typeof vessel !== 'object' || vessel === null) {
      throw new FleetConfigError(`Invalid vessel entry in ${sourcePath}; expected an object.`);
    }

    const { name, remote, description, branch, target } = vessel;

    if (!name || typeof name !== 'string') {
      throw new FleetConfigError(`Vessel entry in ${sourcePath} is missing a valid name.`);
    }

    if (!remote || typeof remote !== 'string') {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} is missing a valid remote git URL.`,
      );
    }

    if (!target || typeof target !== 'string') {
      throw new FleetConfigError(
        `Vessel "${name}" in ${sourcePath} is missing a valid target directory.`,
      );
    }

    if (this.vesselMap.has(name)) {
      const existing = this.vesselMap.get(name);
      throw new FleetConfigError(
        `Duplicate vessel name "${name}" found in ${sourcePath} (already defined in ${existing.source}).`,
      );
    }

    const resolvedTarget = this.resolveTargetPath(target, path.dirname(sourcePath));

    this.vesselMap.set(name, {
      name,
      remote,
      description: typeof description === 'string' ? description : undefined,
      branch: branch && typeof branch === 'string' ? branch : 'main',
      target: resolvedTarget,
      source: sourcePath,
      sourceName: this.manifestNames.get(path.resolve(sourcePath)),
    });
  }

  normalizeIncludeEntry(entry, baseDir) {
    if (typeof entry === 'string') {
      return { includePath: this.resolveIncludePath(entry, baseDir), includeName: undefined };
    }

    if (typeof entry === 'object' && entry !== null) {
      const { path: includePathValue, name } = entry;
      if (!includePathValue || typeof includePathValue !== 'string') {
        throw new FleetConfigError('Include object must provide a string "path".');
      }
      if (name !== undefined && typeof name !== 'string') {
        throw new FleetConfigError('Include name must be a string when provided.');
      }
      const resolvedPath = this.resolveIncludePath(includePathValue, baseDir);
      return { includePath: resolvedPath, includeName: name };
    }

    throw new FleetConfigError('Invalid include entry; expected string path or object with path/name.');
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
  const result = await loader.load();
  return {
    ...result,
    manifestGraph: loader.includeGraph,
  };
}

export { FleetConfigError };
