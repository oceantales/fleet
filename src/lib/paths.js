import os from 'os';
import path from 'path';

export function expandHomePath(value) {
  if (value === '~') {
    return os.homedir();
  }
  if (value.startsWith('~/')) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

export function expandBlockSource(sourcePath, { ensign = null } = {}) {
  return sourcePath
    .replaceAll('{host}', os.hostname())
    // Keep the original host placeholder working while manifests migrate.
    .replace(/%host%/g, os.hostname())
    .replaceAll('{ensign}', ensign ?? '{ensign}');
}

export const VESSEL_PLACEHOLDER = '{vessel}';

export function hasVesselPlaceholder(value) {
  return typeof value === 'string' && value.includes(VESSEL_PLACEHOLDER);
}

export function expandVesselPlaceholder(value, vesselName) {
  if (typeof value !== 'string' || typeof vesselName !== 'string') {
    return value;
  }
  return value.replaceAll(VESSEL_PLACEHOLDER, vesselName);
}
