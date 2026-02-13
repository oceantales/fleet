# Tasks: Update Vessel Name Scoping

## Config Loader Changes

- [ ] Remove global duplicate name rejection in `FleetConfigLoader.addVessel()`
- [ ] Add within-manifest duplicate detection (error only if same name in same manifest file)
- [ ] Store qualifier on each vessel: derive from include entry `name` or manifest directory basename
- [ ] Root manifest vessels get no qualifier (empty/null)
- [ ] Change `vesselMap` key strategy to support duplicates (qualified key when collision exists)
- [ ] Add `qualifier` property to vessel objects in the returned config

## Qualified Name Resolution

- [ ] Create `resolveVesselByName(vessels, nameArg)` utility function
- [ ] Parse `qualifier/name` format from input string
- [ ] When unqualified: find all matches, return single match or error with ambiguity message
- [ ] When qualified: match by qualifier + name, error if not found
- [ ] List qualified options in ambiguity error message
- [ ] Update `scopeVessels` in status.js to use qualified name resolution
- [ ] Update vessel.js `resolveVessel` to use qualified name resolution
- [ ] Update all command entry points that accept vessel name arguments

## Status Display

- [ ] Detect when duplicate names exist across manifests
- [ ] Show qualified names in status output only when needed (duplicates exist)
- [ ] In --deep mode, vessel names within groups remain unqualified
- [ ] Ensure --all, --crew, and scoping work with qualified names

## Command Updates

- [ ] `fleet crew muster` - accept qualified vessel name and sub-fleet scope
- [ ] `fleet checkout` - works with same-named vessels in different sub-fleets
- [ ] `fleet vessel flag` - accept qualified vessel name
- [ ] `fleet vessel backlog` - accept qualified vessel name
- [ ] `fleet abandon` - accept qualified vessel name
- [ ] `fleet logbooks` - accept qualified vessel name
- [ ] `fleet logbooks search` - accept qualified scope

## Testing

- [ ] Unit test: config loader allows cross-manifest duplicate names
- [ ] Unit test: config loader rejects within-manifest duplicate names
- [ ] Unit test: qualifier derived from include name
- [ ] Unit test: qualifier derived from directory basename when no include name
- [ ] Unit test: root manifest vessels have no qualifier
- [ ] Unit test: qualified name resolution (unambiguous, ambiguous, qualified, unknown)
- [ ] Integration test: status shows qualified names for duplicates
- [ ] Integration test: status unchanged when no duplicates
- [ ] Integration test: muster scoped by qualified vessel name
- [ ] Integration test: muster scoped by sub-fleet name
- [ ] Integration test: vessel flag with qualified name
- [ ] Integration test: abandon with qualified name
- [ ] Backward compatibility: all existing tests pass unchanged
