# Tasks: Freight Management Implementation

## Phase 1: Foundation & Format

### Task 1.0: PWD Vessel Detection
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [ ] Detect if PWD matches any vessel target directory from fleet config
- [ ] Return vessel name if PWD is a vessel target
- [ ] Return null/undefined if PWD is not a vessel target
- [ ] Handle symlinks and relative paths correctly
- [ ] Unit tests for various PWD scenarios
- [ ] Reusable helper function for all freight commands

### Task 1.1: Markdown Parser
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [ ] Parse FREIGHT.md files preserving non-checkbox lines
- [ ] Detect checkbox states: `[ ]`, `[~]`, `[x]`
- [ ] Preserve line order during read/write operations
- [ ] Handle missing files gracefully
- [ ] Unit tests for edge cases (empty files, malformed checkboxes, mixed content)

### Task 1.2: FREIGHT.md File Operations
**Owner**: TBD
**Dependencies**: Task 1.1
**Acceptance**:
- [ ] Create FREIGHT.md with template if missing
- [ ] Append new tasks preserving chronological order
- [ ] Update task state in-place without reordering
- [ ] Write operations are atomic (temp file + rename)
- [ ] Integration tests with real FREIGHT.md files

### Task 1.3: Command Structure Decision
**Owner**: TBD
**Dependencies**: None
**Status**: ✅ **COMPLETED** - Selected subcommand pattern with colons
**Acceptance**:
- [x] Choose command naming pattern (A-E from proposal)
- [x] Document rationale in decision log
- [x] Update proposal with final syntax
- [ ] Validate with Fleet maintainers/users

## Phase 2: Core Commands

### Task 2.1: freight:load (Add Task)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3
**Acceptance**:
- [ ] `fleet freight:load [vessel] <task>` adds `- [ ]` entry to FREIGHT.md
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] Validates vessel exists in fleet config
- [ ] Errors if no vessel specified and PWD is not a vessel directory
- [ ] Handles multi-word task descriptions
- [ ] Creates FREIGHT.md with flat structure (no headlines) if missing
- [ ] Prints confirmation with vessel name and task position/line number
- [ ] Error handling for missing vessels, permission issues

### Task 2.2: freight:show (Display Tasks)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.1, Task 1.3
**Acceptance**:
- [ ] `fleet freight:show [vessel]` displays all tasks for specified vessel in chronological order
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] `fleet freight:show --all` aggregates across all vessels with vessel name headers
- [ ] `fleet freight:show` without vessel or --all errors if PWD is not a vessel directory
- [ ] Visual distinction for states (colors, symbols)
- [ ] Shows line numbers as task IDs
- [ ] Handles vessels without FREIGHT.md gracefully (no error, just "No freight")

### Task 2.3: freight:progress (Mark In-Progress)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [ ] `fleet freight:progress [vessel] <id>` changes `[ ]` to `[~]`
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] Accepts line number or search expression for `<id>`
- [ ] Preserves task position in file
- [ ] Validates task ID exists
- [ ] Prints updated task state with content
- [ ] Error handling for invalid IDs

### Task 2.4: freight:done (Mark Complete)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [ ] `fleet freight:done [vessel] <id>` changes checkbox to `[x]`
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] Accepts line number or search expression for `<id>`
- [ ] Preserves task position in file
- [ ] Works from any state (`[ ]` or `[~]` → `[x]`)
- [ ] Prints confirmation with task content
- [ ] Error handling for invalid IDs

### Task 2.5: freight:unload (Remove Task)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [ ] `fleet freight:unload [vessel] <id>` removes task line
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] Accepts line number or search expression for `<id>`
- [ ] Confirms removal with user (or `--force` flag)
- [ ] Handles IDs that don't exist
- [ ] Preserves other content and ordering

### Task 2.6: Task Identification with Search Expressions
**Owner**: TBD
**Dependencies**: Task 1.1
**Acceptance**:
- [ ] Parse `<id>` parameter as line number if numeric
- [ ] Treat non-numeric `<id>` as search expression
- [ ] Case-insensitive matching by default
- [ ] Single match → use task automatically
- [ ] Multiple matches → fallback to fzf selection (Task 3.3)
- [ ] Zero matches → error with helpful message
- [ ] Report which task was matched for clarity

## Phase 3: Interactive Mode

### Task 3.1: Interactive Mode Entry
**Owner**: TBD
**Dependencies**: Task 1.0, Task 2.2, Task 3.3 (Enquirer integration)
**Acceptance**:
- [ ] `fleet freight [vessel]` enters interactive mode
- [ ] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [ ] `fleet freight` without vessel prompts for vessel selection via Enquirer Select prompt
- [ ] Displays current freight list using Task 2.2 output
- [ ] Shows available actions menu (Enquirer prompts)
- [ ] Clean exit with Ctrl+C or quit command
- [ ] Single npm dependency: enquirer

### Task 3.2: Interactive State Management
**Owner**: TBD
**Dependencies**: Task 3.1, Tasks 2.3-2.5, Task 3.3
**Acceptance**:
- [ ] User can select task via Enquirer AutoComplete (fuzzy search)
- [ ] Mark tasks in-progress, done, or delete
- [ ] Real-time display updates after actions (re-render freight list)
- [ ] Input validation and error messages
- [ ] Enquirer Select prompt for action selection (Progress/Done/Unload/Quit)

### Task 3.3: Enquirer Integration
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [ ] Install enquirer as dependency (only 1 transitive dep: ansi-colors)
- [ ] Use Enquirer Select prompt for vessel selection
- [ ] Use Enquirer AutoComplete for task selection with fuzzy matching
- [ ] Format task list with line numbers and state indicators ([ ]/[~]/[x])
- [ ] Handle Enquirer cancel events (Ctrl+C)
- [ ] Validate enquirer is available (should always be, as it's in package.json)

## Phase 4: Integration & Polish

### Task 4.1: CLI Help & Documentation
**Owner**: TBD
**Dependencies**: Tasks 2.1-2.6
**Acceptance**:
- [ ] `fleet help freight` shows command overview with subcommand pattern
- [ ] `fleet help freight:load`, `freight:show`, `freight:progress`, `freight:done`, `freight:unload` detailed help
- [ ] Examples for common workflows (line numbers, search expressions, PWD auto-detection)
- [ ] Document nvim plugin compatibility (checkmate.nvim, mkdx, toggle-checkbox.nvim)
- [ ] Markdown format reference in help (flat structure, checkbox syntax)
- [ ] Document Enquirer dependency for interactive mode (automatically available)
- [ ] Explain PWD vessel auto-detection behavior

### Task 4.2: Integration with Existing Commands
**Owner**: TBD
**Dependencies**: Task 1.3
**Acceptance**:
- [ ] Subcommands `freight:load`, `freight:show`, `freight:progress`, `freight:done`, `freight:unload` registered in cli.js
- [ ] `freight` (no colon) registered for interactive mode
- [ ] Help text appears in main `fleet` usage output
- [ ] Consistent error handling with other commands
- [ ] Config loading reuses existing loadFleetConfig
- [ ] Consistent vessel validation pattern
- [ ] Add `enquirer` to package.json dependencies

### Task 4.3: Testing & Edge Cases
**Owner**: TBD
**Dependencies**: All Phase 2 tasks
**Acceptance**:
- [ ] Unit tests for all command handlers
- [ ] Integration tests with fixture FREIGHT.md files
- [ ] Test chronological ordering preservation
- [ ] Test concurrent access scenarios
- [ ] Test non-checkbox content preservation

### Task 4.4: Documentation & Examples
**Owner**: TBD
**Dependencies**: Task 4.1
**Acceptance**:
- [ ] README section on freight management
- [ ] Tutorial for common workflows
- [ ] FREIGHT.md format specification doc
- [ ] nvim plugin setup guide
- [ ] Troubleshooting section

## Phase 5: Future Enhancements (Optional)

### Task 5.1: Aggregate View
**Owner**: TBD
**Dependencies**: Task 2.2
**Acceptance**:
- [ ] `fleet freight` (no vessel) shows all vessels' freight
- [ ] Group by vessel or show flat chronological list
- [ ] Filter by state across fleet

### Task 5.2: State Filtering
**Owner**: TBD
**Dependencies**: Task 2.2
**Acceptance**:
- [ ] `--open`, `--in-progress`, `--done` flags
- [ ] Multiple filters combinable
- [ ] Works in both list and interactive modes

### Task 5.3: Task Reordering (Manual)
**Owner**: TBD
**Dependencies**: Task 3.2
**Acceptance**:
- [ ] Interactive mode allows moving tasks up/down
- [ ] Preserves state during reorder
- [ ] Updates file maintaining markdown structure

## Testing Strategy
- **Unit tests**: Markdown parser, file operations, state transitions
- **Integration tests**: End-to-end command workflows with temporary git repos
- **Manual testing**: nvim plugin compatibility (checkmate.nvim, mkdx)
- **Performance**: Ensure reasonable performance with 100+ tasks per vessel

## Rollout Plan
1. Merge Phase 1 & 2 for basic CLI functionality
2. Gather user feedback on command syntax and UX
3. Add interactive mode (Phase 3) in follow-up release
4. Polish documentation and examples (Phase 4)
5. Consider Phase 5 enhancements based on usage patterns

## Implementation Decisions Made

1. **Task IDs**: Line numbers (with search expression support)
2. **Interactive UI**: Enquirer (1 npm dependency: ansi-colors)
   - Built-in fuzzy search via AutoComplete
   - Cross-platform, no system binary required
   - ~4ms load time, used by eslint/webpack/yarn
3. **Command syntax**: Subcommand pattern with colons (`freight:load`, `freight:show`, `freight:done`)
   - `freight:show` (not `list`) avoids ambiguity
4. **File structure**: Flat list, no headlines by default
5. **Search matching**: Case-insensitive by default
6. **File operations**: Atomic writes only (temp file + rename), no file locking
7. **Vessel auto-detection**: When PWD is a vessel target, `[vessel]` parameter is optional (like git)
   - `fleet freight:show` inside vessel directory → auto-detect
   - `fleet freight:load "task"` inside vessel directory → auto-detect
   - All commands support this convenience feature

## Open Implementation Questions

1. Should we validate vessel target directory exists before all operations?
2. Should `freight:show --all` display with vessel grouping headers or flat chronological across all vessels?
