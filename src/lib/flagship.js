import path from 'node:path';

import { deriveCrewRootFromConfiguredPaths } from './crew.js';

const CONTENT_HUB_VESSEL = 'content-hub';

export function resolveFlagshipBearings(vessels) {
  const contentHub = vessels.find((vessel) => vessel.name === CONTENT_HUB_VESSEL);
  if (!contentHub) {
    return { mode: 'legacy', base_root: null, overlay_root: null, flagship_vessel: null };
  }

  const result = {
    mode: 'split',
    base_root: path.resolve(contentHub.target),
    overlay_root: null,
    flagship_vessel: null,
  };
  if (!contentHub.flagship) return result;

  const flagship = vessels.find(
    (vessel) => vessel.name === contentHub.flagship
      && path.resolve(vessel.source) === path.resolve(contentHub.source),
  );
  if (!flagship) {
    throw new Error(
      `content-hub references unknown flagship "${contentHub.flagship}" in this fleet manifest`,
    );
  }

  result.flagship_vessel = contentHub.flagship;
  result.overlay_root = path.resolve(flagship.target, CONTENT_HUB_VESSEL);
  return result;
}

export function buildFleetTopologyBlock({ fleetCrew, vessels }) {
  const contentHub = vessels.find((vessel) => vessel.name === CONTENT_HUB_VESSEL);
  if (!contentHub) return null;

  const bearings = resolveFlagshipBearings(vessels);
  // agents_md is only one of the ways a crew repo is configured; fall back to
  // the agents/commands/skills/cargo conventions so the topology block still
  // names the crew repo when no fleet-level agents_md is set.
  const configuredCrewRoot = deriveCrewRootFromConfiguredPaths(fleetCrew);
  const crewRoot = configuredCrewRoot ? path.resolve(configuredCrewRoot) : null;
  const lines = [
    '## Fleet topology',
    `- Agents/crew repo: ${crewRoot ?? 'not configured'}`,
    `- Content-hub base repo: ${bearings.base_root}`,
  ];
  if (bearings.flagship_vessel) {
    lines.push(`- Flagship vessel: ${bearings.flagship_vessel}`);
    lines.push(
      '- Write sphere-confidential routing state, pre-evaluations, and evaluations only to that flagship overlay.',
    );
  } else {
    lines.push('- Flagship overlay: none (base-only fleet).');
    lines.push(
      '- This fleet may write only neutral fetched content to the base; do not create sphere-confidential routing state, pre-evaluations, or evaluations here.',
    );
  }
  return lines.join('\n');
}
