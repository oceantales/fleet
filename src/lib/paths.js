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

export function expandBlockSource(sourcePath) {
  return sourcePath.replace(/%host%/g, os.hostname());
}
