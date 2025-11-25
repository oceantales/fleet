# Tasks: Freight Management Implementation

## Phase 1: Foundation & Format

### Task 1.0: PWD Vessel Detection
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [x] Detect if PWD matches any vessel target directory from fleet config
- [x] Return vessel name if PWD is a vessel target
- [x] Return null/undefined if PWD is not a vessel target
- [x] Handle symlinks and relative paths correctly
- [x] Unit tests for various PWD scenarios
- [x] Reusable helper function for all freight commands

### Task 1.1: Markdown Parser
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [x] Parse FREIGHT.md files preserving non-checkbox lines
- [x] Detect checkbox states: `[ ]`, `[~]`, `[x]`
- [x] Preserve line order during read/write operations
- [x] Handle missing files gracefully
- [x] Unit tests for edge cases (empty files, malformed checkboxes, mixed content)

### Task 1.2: FREIGHT.md File Operations
**Owner**: TBD
**Dependencies**: Task 1.1
**Acceptance**:
- [x] Create FREIGHT.md with template if missing
- [x] Append new tasks preserving chronological order
- [x] Update task state in-place without reordering
- [x] Write operations are atomic (temp file + rename)
- [x] Integration tests with real FREIGHT.md files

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
- [x] `fleet freight:load [vessel] <task>` adds `- [ ]` entry to FREIGHT.md
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] Validates vessel exists in fleet config
- [x] Errors if no vessel specified and PWD is not a vessel directory
- [x] Handles multi-word task descriptions
- [x] Creates FREIGHT.md with flat structure (no headlines) if missing
- [x] Prints confirmation with vessel name and task position/line number
- [x] Error handling for missing vessels, permission issues

### Task 2.2: freight:show (Display Tasks)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.1, Task 1.3
**Acceptance**:
- [x] `fleet freight:show [vessel]` displays all tasks for specified vessel in chronological order
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] `fleet freight:show --all` aggregates across all vessels with vessel name headers
- [x] `fleet freight:show` without vessel or --all errors if PWD is not a vessel directory
- [x] Visual distinction for states (colors, symbols)
- [x] Shows line numbers as task IDs
- [x] Handles vessels without FREIGHT.md gracefully (no error, just "No freight")

### Task 2.3: freight:progress (Mark In-Progress)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [x] `fleet freight:progress [vessel] <id>` changes `[ ]` to `[~]`
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] Accepts line number or search expression for `<id>`
- [x] Preserves task position in file
- [x] Validates task ID exists
- [x] Prints updated task state with content
- [x] Error handling for invalid IDs

### Task 2.4: freight:done (Mark Complete)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [x] `fleet freight:done [vessel] <id>` changes checkbox to `[x]`
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] Accepts line number or search expression for `<id>`
- [x] Preserves task position in file
- [x] Works from any state (`[ ]` or `[~]` → `[x]`)
- [x] Prints confirmation with task content
- [x] Error handling for invalid IDs

### Task 2.5: freight:unload (Remove Task)
**Owner**: TBD
**Dependencies**: Task 1.0, Task 1.2, Task 1.3, Task 2.6 (search expressions)
**Acceptance**:
- [x] `fleet freight:unload [vessel] <id>` removes task line
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] Accepts line number or search expression for `<id>`
- [x] Confirms removal with user (or `--force` flag)
- [x] Handles IDs that don't exist
- [x] Preserves other content and ordering

### Task 2.6: Task Identification with Search Expressions
**Owner**: TBD
**Dependencies**: Task 1.1
**Acceptance**:
- [x] Parse `<id>` parameter as line number if numeric
- [x] Treat non-numeric `<id>` as search expression
- [x] Case-insensitive matching by default
- [x] Single match → use task automatically
- [x] Multiple matches → fallback to Enquirer AutoComplete selection (Task 3.3)
- [x] Zero matches → error with helpful message
- [x] Report which task was matched for clarity

## Phase 3: Interactive Mode

### Task 3.1: Interactive Mode Entry
**Owner**: TBD
**Dependencies**: Task 1.0, Task 2.2, Task 3.3 (Enquirer integration)
**Acceptance**:
- [x] `fleet freight [vessel]` enters interactive mode
- [x] Auto-detects vessel from PWD if `[vessel]` omitted (Task 1.0)
- [x] `fleet freight` without vessel prompts for vessel selection via Enquirer Select prompt
- [x] Displays current freight list using Task 2.2 output
- [x] Shows available actions menu (Enquirer prompts)
- [x] Clean exit with Ctrl+C or quit command
- [x] Single npm dependency: enquirer

### Task 3.2: Interactive State Management
**Owner**: TBD
**Dependencies**: Task 3.1, Tasks 2.3-2.5, Task 3.3
**Acceptance**:
- [x] User can select task via Enquirer AutoComplete (fuzzy search)
- [x] Mark tasks in-progress, done, or delete
- [x] Real-time display updates after actions (re-render freight list)
- [x] Input validation and error messages
- [x] Enquirer Select prompt for action selection (Progress/Done/Unload/Quit)

### Task 3.3: Enquirer Integration
**Owner**: TBD
**Dependencies**: None
**Acceptance**:
- [x] Install enquirer as dependency (only 1 transitive dep: ansi-colors)
- [x] Use Enquirer Select prompt for vessel selection
- [x] Use Enquirer AutoComplete for task selection with fuzzy matching
- [x] Format task list with line numbers and state indicators ([ ]/[~]/[x])
- [x] Handle Enquirer cancel events (Ctrl+C)
- [x] Validate enquirer is available (should always be, as it's in package.json)

## Phase 4: Integration & Polish

### Task 4.1: CLI Help & Documentation
**Owner**: TBD
**Dependencies**: Tasks 2.1-2.6
**Acceptance**:
- [x] `fleet help freight` shows command overview with subcommand pattern
- [x] `fleet help freight:load`, `freight:show`, `freight:progress`, `freight:done`, `freight:unload` detailed help
- [ ] Examples for common workflows (line numbers, search expressions, PWD auto-detection)
- [ ] Document nvim plugin compatibility (checkmate.nvim, mkdx, toggle-checkbox.nvim)
- [ ] Markdown format reference in help (flat structure, checkbox syntax)
- [ ] Document Enquirer dependency for interactive mode (automatically available)
- [ ] Explain PWD vessel auto-detection behavior

### Task 4.2: Integration with Existing Commands
**Owner**: TBD
**Dependencies**: Task 1.3
**Acceptance**:
- [x] Subcommands `freight:load`, `freight:show`, `freight:progress`, `freight:done`, `freight:unload` registered in cli.js
- [x] `freight` (no colon) registered for interactive mode
- [x] Help text appears in main `fleet` usage output
- [x] Consistent error handling with other commands
- [x] Config loading reuses existing loadFleetConfig
- [x] Consistent vessel validation pattern
- [x] Add `enquirer` to package.json dependencies

### Task 4.3: Testing & Edge Cases
**Owner**: TBD
**Dependencies**: All Phase 2 tasks
**Acceptance**:
- [x] Unit tests for all command handlers
- [x] Integration tests with fixture FREIGHT.md files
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
