import { resolveFlagshipBearings } from '../lib/flagship.js';

export function printFlagshipBearings(vessels) {
  const bearings = resolveFlagshipBearings(vessels);
  console.log(JSON.stringify(bearings));
  return bearings;
}
