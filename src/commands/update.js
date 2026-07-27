import { access } from 'fs/promises';
import { constants } from 'fs';
import { ensureCleanWorkingTree, runGit } from '../lib/git.js';
import { findCrewVessel } from '../lib/crew.js';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function inspectOrigin(vessel) {
  const repoPath = vessel.target;
  if (!(await exists(repoPath))) {
    return { vessel, status: 'missing' };
  }

  try {
    await runGit(['rev-parse', '--git-dir'], { cwd: repoPath });
  } catch (error) {
    return { vessel, status: 'error', error: `target is not a git repository - ${error.message}` };
  }

  try {
    const remotes = (await runGit(['remote'], { cwd: repoPath }))
      .split(/\r?\n/)
      .map((remote) => remote.trim())
      .filter(Boolean);
    const originExists = remotes.includes('origin');
    const fetchUrl = originExists
      ? (await runGit(['remote', 'get-url', 'origin'], { cwd: repoPath })).trim()
      : null;

    let pushUrls = [];
    if (originExists) {
      try {
        pushUrls = (await runGit(['config', '--get-all', 'remote.origin.pushurl'], { cwd: repoPath }))
          .split(/\r?\n/)
          .map((remote) => remote.trim())
          .filter(Boolean);
      } catch (error) {
        if (error.code !== 1) {
          throw error;
        }
      }
    }

    const fetchNeedsAlignment = !originExists || fetchUrl !== vessel.remote;
    const pushNeedsAlignment = pushUrls.length > 0 && pushUrls.some((url) => url !== vessel.remote);

    return {
      vessel,
      status: fetchNeedsAlignment || pushNeedsAlignment ? 'mismatch' : 'aligned',
      originExists,
      fetchUrl,
      pushUrls,
      fetchNeedsAlignment,
      pushNeedsAlignment,
    };
  } catch (error) {
    return { vessel, status: 'error', error: `failed to inspect origin - ${error.message}` };
  }
}

function formatFlagPlan(plan) {
  const changes = [];
  if (plan.fetchNeedsAlignment) {
    if (plan.originExists) {
      changes.push(`origin: ${plan.fetchUrl} -> ${plan.vessel.remote}`);
    } else {
      changes.push(`origin: <missing> -> ${plan.vessel.remote}`);
    }
  }
  if (plan.pushNeedsAlignment) {
    changes.push(`push URL: ${plan.pushUrls.join(', ')} -> ${plan.vessel.remote}`);
  }
  return `[align-flags] ${plan.vessel.name}: ${changes.join('; ')}`;
}

async function confirmFlagAlignment(count) {
  const { createInterface } = await import('node:readline/promises');
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await readline.question(
      `Align flags for ${count} vessel${count === 1 ? '' : 's'} and continue updating? [y/N] `,
    );
    return /^(y|yes)$/i.test(answer.trim());
  } finally {
    readline.close();
  }
}

async function applyFlagPlan(plan) {
  const { vessel } = plan;
  if (!plan.originExists) {
    await runGit(['remote', 'add', 'origin', vessel.remote], { cwd: vessel.target });
  } else if (plan.fetchNeedsAlignment) {
    await runGit(['remote', 'set-url', 'origin', vessel.remote], { cwd: vessel.target });
  }

  if (plan.pushNeedsAlignment) {
    await runGit(['config', '--replace-all', 'remote.origin.pushurl', vessel.remote], {
      cwd: vessel.target,
    });
  }
}

export async function alignVesselFlags(
  vessels,
  {
    dryRun = false,
    yes = false,
    interactive = process.stdin.isTTY === true && process.stdout.isTTY === true,
    confirm = confirmFlagAlignment,
  } = {},
) {
  const inspections = [];
  for (const vessel of vessels) {
    inspections.push(await inspectOrigin(vessel));
  }

  const eligibleVessels = [];
  const plans = [];
  for (const inspection of inspections) {
    if (inspection.status === 'missing') {
      console.warn(`[missing] ${inspection.vessel.name}: repository not cloned`);
      continue;
    }
    if (inspection.status === 'error') {
      console.error(`[error] ${inspection.vessel.name}: ${inspection.error}`);
      continue;
    }
    if (inspection.status === 'aligned') {
      eligibleVessels.push(inspection.vessel);
      continue;
    }
    plans.push(inspection);
  }

  for (const plan of plans) {
    console.log(formatFlagPlan(plan));
  }

  if (dryRun) {
    if (plans.length === 0) {
      console.log('[align-flags] all present vessel flags already match their manifests');
    }
    return { proceed: false, dryRun: true, vessels: [] };
  }

  if (plans.length === 0) {
    return { proceed: true, vessels: eligibleVessels };
  }

  if (!yes) {
    if (!interactive) {
      console.error('[align-flags] Refusing to change flags without a terminal; rerun with --yes.');
      return { proceed: false, exitCode: 1, vessels: [] };
    }
    if (!(await confirm(plans.length))) {
      console.log('[align-flags] cancelled; no flags were changed');
      return { proceed: false, vessels: [] };
    }
  }

  for (const plan of plans) {
    try {
      await applyFlagPlan(plan);
      eligibleVessels.push(plan.vessel);
      console.log(`[align-flags] ${plan.vessel.name}: flag aligned`);
    } catch (error) {
      console.error(`[error] ${plan.vessel.name}: failed to align flag - ${error.message}`);
    }
  }

  return { proceed: true, vessels: eligibleVessels };
}

export async function updateVessels(
  vessels,
  { fleetCrew = null, alignFlags = false, dryRun = false, yes = false, interactive, confirm } = {},
) {
  let vesselsToUpdate = vessels;
  if (alignFlags) {
    const alignment = await alignVesselFlags(vessels, { dryRun, yes, interactive, confirm });
    if (!alignment.proceed) {
      return alignment;
    }
    vesselsToUpdate = alignment.vessels;
  }

  const crewVessel = findCrewVessel(vesselsToUpdate, fleetCrew);
  const orderedVessels = crewVessel
    ? [crewVessel, ...vesselsToUpdate.filter((v) => v.name !== crewVessel.name)]
    : vesselsToUpdate;

  for (const vessel of orderedVessels) {
    const repoPath = vessel.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      console.warn(`[missing] ${vessel.name}: repository not cloned`);
      continue;
    }

    try {
      await runGit(['fetch', 'origin'], { cwd: repoPath, capture: false });
    } catch (error) {
      console.error(`[error] ${vessel.name}: failed to fetch origin - ${error.message}`);
      continue;
    }

    let statusLines;
    try {
      statusLines = await ensureCleanWorkingTree(repoPath);
    } catch (error) {
      console.error(`[error] ${vessel.name}: unable to read status - ${error.message}`);
      continue;
    }

    if (statusLines.length > 0) {
      console.warn(
        `[skip] ${vessel.name}: local changes detected (${statusLines.length} files); resolve before updating`,
      );
      continue;
    }

    try {
      const currentBranch = (
        await runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoPath, capture: true })
      ).trim();
      const headCommit = (
        await runGit(['rev-parse', 'HEAD'], { cwd: repoPath, capture: true })
      ).trim();
      const originCommit = (
        await runGit(['rev-parse', `origin/${vessel.branch}`], { cwd: repoPath, capture: true })
      ).trim();

      if (currentBranch === vessel.branch && headCommit === originCommit) {
        console.info(`[up-to-date] ${vessel.name}`);
        continue;
      }
    } catch {
      // If any ref doesn't exist, proceed with rebase
    }

    try {
      await runGit(['rebase', `origin/${vessel.branch}`], { cwd: repoPath, capture: false });
      console.log(`[updated] ${vessel.name}: rebased ${vessel.branch} onto origin/${vessel.branch}`);

      // Run post-update hooks if defined
      if (Array.isArray(vessel.postUpdate) && vessel.postUpdate.length > 0) {
        for (const hook of vessel.postUpdate) {
          try {
            const { execSync } = require('child_process');
            execSync(hook, { cwd: repoPath, stdio: 'inherit' });
            console.log(`[hook] ${vessel.name}: ran ${hook}`);
          } catch (hookError) {
            console.error(`[hook-error] ${vessel.name}: hook failed: ${hook} — ${hookError.message}`);
          }
        }
      }
    } catch (error) {
      let aborted = false;
      try {
        await runGit(['rebase', '--abort'], { cwd: repoPath, capture: false });
        aborted = true;
      } catch {
        // ignore abort failure; either no rebase in progress or abort failed
      }

      if (aborted) {
        console.error(
          `[conflict] ${vessel.name}: rebase aborted due to conflicts; resolve manually and rerun update.`,
        );
      } else {
        console.error(
          `[error] ${vessel.name}: failed during rebase - ${error.message}`,
        );
      }
    }
  }

  return { proceed: true, vessels: vesselsToUpdate };
}
