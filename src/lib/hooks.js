import { spawn } from 'node:child_process';

function formatHook(command) {
  return Array.isArray(command) ? JSON.stringify(command) : command;
}

/**
 * Run a hook to completion, sharing the terminal with it.
 *
 * Mirrors `scripts`: a string runs in a shell, an array is one command with
 * its arguments.
 *
 * @param {string|string[]} command
 * @param {string} cwd
 * @returns {Promise<string|null>} Why the hook failed, or null on success.
 */
function runHook(command, cwd) {
  const [file, args, shell] = Array.isArray(command)
    ? [command[0], command.slice(1), false]
    : [command, [], true];

  return new Promise((resolve) => {
    const child = spawn(file, args, { cwd, stdio: 'inherit', shell });
    child.on('error', (error) => resolve(error.message));
    child.on('close', (code, signal) => {
      if (signal) {
        resolve(`terminated by signal ${signal}`);
      } else {
        resolve(code === 0 ? null : `exited with code ${code}`);
      }
    });
  });
}

/**
 * Run the root manifest's post_muster hook, if it declares one.
 *
 * Hooks of included manifests are only reported: an include may belong to
 * someone else, and running its hook would let them execute code here.
 *
 * @param {object|null} postMuster - `postMuster` of the loaded fleet.
 * @param {object} options
 * @param {boolean} [options.dryRun=false] - Print the hook instead of running it.
 * @returns {Promise<boolean>} False when the hook failed.
 */
export async function runPostMusterHook(postMuster, { dryRun = false } = {}) {
  for (const manifest of postMuster?.skipped ?? []) {
    console.log(`[hook] skipped post_muster of included manifest ${manifest}`);
  }

  const command = postMuster?.command ?? null;
  if (command === null) {
    return true;
  }

  if (dryRun) {
    console.log(`[dry-run] hook post_muster: ${formatHook(command)}`);
    return true;
  }

  console.log(`[hook] post_muster: ${formatHook(command)}`);
  const failure = await runHook(command, postMuster.cwd);
  if (failure !== null) {
    console.error(`[hook-error] post_muster failed: ${failure}`);
    return false;
  }
  return true;
}
