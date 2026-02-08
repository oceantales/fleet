# Tasks: Add Crew Configuration

## Config Parsing & Validation

- [ ] Extend `FleetConfigLoader` to parse top-level `crew` key from manifest YAML
- [ ] Parse `crew.assistants` with default `[claude, opencode, codex, gemini]`
- [ ] Parse `crew.agents`, `crew.commands`, `crew.skills` (string or array of strings)
- [ ] Parse `crew.agents_md` and `crew.claude_md` (string paths)
- [ ] Parse `crew.cargo` as a mapping of name -> path
- [ ] Parse `crew.logbooks` as an array of relative paths
- [ ] Resolve all crew paths relative to manifest file directory (reuse existing path resolution)
- [ ] Support absolute paths and tilde expansion for crew paths
- [ ] Emit warnings (not errors) for crew source paths that don't exist on disk

## Vessel-Level Crew

- [ ] Parse optional `crew` block within each vessel entry
- [ ] Validate vessel `assistants` is a subset of fleet-level `assistants`
- [ ] Implement crew merge logic: fleet-level + vessel-level, vessel wins on conflicts
- [ ] Implement cargo merge logic: fleet-level + vessel-level by logical name
- [ ] Implement logbooks merge logic: fleet-level + vessel-level, deduplicated union

## Agent Filename Convention

- [ ] Implement agent file name parser: detect `<name>.<assistant>.md` pattern
- [ ] Route assistant-suffixed agents to matching assistant only
- [ ] Route unsuffixed agents to all configured assistants
- [ ] Add validation warning for agent files with unrecognized assistant suffixes

## Testing

- [ ] Unit tests for crew config parsing (all keys, defaults, missing keys)
- [ ] Unit tests for path resolution (relative, absolute, tilde)
- [ ] Unit tests for fleet/vessel crew merging (precedence, deduplication)
- [ ] Unit tests for agent filename convention parsing
- [ ] Unit tests for cargo merge logic
- [ ] Unit tests for logbooks merge logic
- [ ] Unit tests for backward compatibility (no crew key)
- [ ] Integration test with multi-level manifest (includes + crew at different levels)
