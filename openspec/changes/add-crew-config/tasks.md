# Tasks: Add Crew Configuration

## Config Parsing & Validation

- [x] Extend `FleetConfigLoader` to parse top-level `crew` key from manifest YAML
- [x] Parse `crew.assistants` with default `[claude, opencode, codex, gemini]`
- [x] Parse `crew.agents`, `crew.commands`, `crew.skills` (string or array of strings)
- [x] Parse `crew.agents_md` and `crew.claude_md` (string paths)
- [x] Parse `crew.cargo` as a mapping of name -> path
- [x] Parse `crew.logbooks` as an array of relative paths
- [x] Resolve all crew paths relative to manifest file directory (reuse existing path resolution)
- [x] Support absolute paths and tilde expansion for crew paths
- [x] Emit warnings (not errors) for crew source paths that don't exist on disk

## Vessel-Level Crew

- [x] Parse optional `crew` block within each vessel entry
- [x] Validate vessel `assistants` is a subset of fleet-level `assistants`
- [x] Implement crew merge logic: fleet-level + vessel-level, vessel wins on conflicts
- [x] Implement cargo merge logic: fleet-level + vessel-level by logical name
- [x] Implement logbooks merge logic: fleet-level + vessel-level, deduplicated union

## Agent Filename Convention

- [x] Implement agent file name parser: detect `<name>.<assistant>.md` pattern
- [x] Route assistant-suffixed agents to matching assistant only
- [x] Route unsuffixed agents to all configured assistants
- [x] Add validation warning for agent files with unrecognized assistant suffixes

## Testing

- [x] Unit tests for crew config parsing (all keys, defaults, missing keys)
- [x] Unit tests for path resolution (relative, absolute, tilde)
- [x] Unit tests for fleet/vessel crew merging (precedence, deduplication)
- [x] Unit tests for agent filename convention parsing
- [x] Unit tests for cargo merge logic
- [x] Unit tests for logbooks merge logic
- [x] Unit tests for backward compatibility (no crew key)
- [x] Integration test with multi-level manifest (includes + crew at different levels)
