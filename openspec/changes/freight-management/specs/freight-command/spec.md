# Freight Command Specification

## ADDED Requirements

### Requirement: Freight Load Command
Fleet MUST provide a command to add TODO items (freight) to a vessel's FREIGHT.md file, preserving chronological order and using markdown checkbox syntax.

#### Scenario: Add task to existing vessel with explicit name
- **GIVEN** a vessel named `ocean-app` exists in the fleet configuration
- **AND** the vessel's target directory exists
- **WHEN** user runs `fleet freight:load ocean-app "Setup authentication"`
- **THEN** Fleet appends `- [ ] Setup authentication` to `<vessel-target>/FREIGHT.md`
- **AND** creates FREIGHT.md if it doesn't exist
- **AND** reports success with task position

#### Scenario: Add task with PWD auto-detection
- **GIVEN** PWD is `/home/user/projects/ocean-app`
- **AND** `/home/user/projects/ocean-app` is the target directory for vessel `ocean-app`
- **WHEN** user runs `fleet freight:load "Fix login bug"` (no vessel specified)
- **THEN** Fleet auto-detects vessel as `ocean-app`
- **AND** appends `- [ ] Fix login bug` to `/home/user/projects/ocean-app/FREIGHT.md`
- **AND** reports success with vessel name and task position

#### Scenario: Add task to vessel without FREIGHT.md
- **GIVEN** a vessel exists locally but has no FREIGHT.md file
- **WHEN** user runs freight load command
- **THEN** Fleet creates FREIGHT.md with header `# Freight for <vessel-name>`
- **AND** appends the task as `- [ ] <task description>`
- **AND** preserves executable bit and ownership

#### Scenario: Reject load when not in vessel directory and no vessel specified
- **GIVEN** PWD is `/home/user/workspace` (not a vessel target)
- **AND** no vessel name is provided
- **WHEN** user runs `fleet freight:load "Some task"`
- **THEN** Fleet exits with error "Not in a vessel directory. Please specify <vessel> or run from a vessel directory"
- **AND** lists available vessels as suggestion

#### Scenario: Reject load for invalid vessel name
- **GIVEN** a vessel name `nonexistent-vessel` doesn't exist in fleet configuration
- **WHEN** user runs `fleet freight:load nonexistent-vessel "Some task"`
- **THEN** Fleet exits with error "Vessel 'nonexistent-vessel' not found in fleet"
- **AND** prints available vessel names as suggestion

### Requirement: Freight Show Command
Fleet MUST provide a command to display all freight items from a vessel's FREIGHT.md in chronological order.

#### Scenario: Show freight for explicit vessel
- **GIVEN** a vessel `ocean-app` has FREIGHT.md with multiple checkbox items in various states
- **WHEN** user runs `fleet freight:show ocean-app`
- **THEN** Fleet displays all checkbox lines with task IDs (line numbers)
- **AND** preserves original file order regardless of checkbox state
- **AND** visually distinguishes states: `[ ]` open, `[~]` in-progress, `[x]` done
- **AND** omits non-checkbox lines from task list but preserves them in file

#### Scenario: Show freight with PWD auto-detection
- **GIVEN** PWD is `/home/user/projects/ocean-app` (vessel target)
- **AND** `ocean-app` has FREIGHT.md with tasks
- **WHEN** user runs `fleet freight:show` (no vessel specified)
- **THEN** Fleet auto-detects vessel as `ocean-app`
- **AND** displays all tasks for ocean-app

#### Scenario: Show freight for vessel without FREIGHT.md
- **GIVEN** a vessel has no FREIGHT.md file
- **WHEN** user runs `fleet freight:show <vessel>`
- **THEN** Fleet reports "No freight found for <vessel>"
- **AND** exits successfully without error

#### Scenario: Show freight from all vessels
- **GIVEN** multiple vessels have FREIGHT.md files
- **WHEN** user runs `fleet freight:show --all`
- **THEN** Fleet displays freight grouped by vessel name
- **AND** shows vessel name headers separating each vessel's tasks

#### Scenario: Error when no vessel specified and not in vessel directory
- **GIVEN** PWD is `/home/user/workspace` (not a vessel target)
- **WHEN** user runs `fleet freight:show` (no vessel, no --all)
- **THEN** Fleet exits with error "Not in a vessel directory. Specify <vessel> or use --all"
- **AND** suggests available vessels

### Requirement: Freight State Transitions
Fleet MUST provide commands to mark freight items as in-progress or done while preserving chronological position in FREIGHT.md.

#### Scenario: Mark task as in-progress
- **GIVEN** a vessel has FREIGHT.md with task ID 3 in state `- [ ]`
- **WHEN** user runs freight progress command with vessel and task ID
- **THEN** Fleet changes line 3 checkbox from `[ ]` to `[~]`
- **AND** preserves task position (remains line 3)
- **AND** preserves all other file content and ordering
- **AND** reports updated state

#### Scenario: Mark task as done
- **GIVEN** a vessel has FREIGHT.md with task ID 5 in state `- [ ]` or `- [~]`
- **WHEN** user runs freight done command with vessel and task ID
- **THEN** Fleet changes line 5 checkbox to `[x]`
- **AND** preserves task position (remains line 5)
- **AND** preserves all other file content and ordering
- **AND** reports completion

#### Scenario: Invalid task ID
- **GIVEN** a vessel has FREIGHT.md with 10 tasks
- **WHEN** user runs state transition with task ID 15
- **THEN** Fleet exits with error "Task ID 15 not found"
- **AND** does not modify FREIGHT.md

### Requirement: Freight Unload Command
Fleet MUST provide a command to remove freight items from FREIGHT.md.

#### Scenario: Remove specific task by line number
- **GIVEN** a vessel has FREIGHT.md with task on line 7
- **WHEN** user runs `fleet freight:unload <vessel> 7`
- **THEN** Fleet removes line 7 from FREIGHT.md
- **AND** preserves all other content
- **AND** reports removal success

#### Scenario: Remove with confirmation
- **GIVEN** a vessel has FREIGHT.md with task ID 2
- **WHEN** user runs freight unload without force flag
- **THEN** Fleet prompts for confirmation
- **AND** removes task only if user confirms
- **OR** cancels operation if user declines

### Requirement: Task Identification with Search Expressions
Fleet MUST support both line numbers and search expressions for identifying tasks in state transition and unload commands.

#### Scenario: Identify task by line number
- **GIVEN** a vessel has FREIGHT.md with 10 tasks
- **WHEN** user runs `fleet freight:done <vessel> 5`
- **THEN** Fleet marks task on line 5 as done
- **AND** reports success showing task content

#### Scenario: Search expression matches single task
- **GIVEN** a vessel has FREIGHT.md with tasks including "- [ ] Setup user authentication"
- **AND** no other task contains "user auth"
- **WHEN** user runs `fleet freight:done <vessel> "user auth"`
- **THEN** Fleet identifies the matching task automatically
- **AND** marks it as done without prompting
- **AND** reports which task was matched

#### Scenario: Search expression matches multiple tasks
- **GIVEN** a vessel has FREIGHT.md with 3 tasks containing "database"
- **WHEN** user runs `fleet freight:progress <vessel> "database"`
- **THEN** Fleet presents fzf interface with the 3 matching tasks
- **AND** user selects one task interactively
- **AND** Fleet marks the selected task as in-progress

#### Scenario: Search expression matches zero tasks
- **GIVEN** a vessel has FREIGHT.md without any task containing "deployment"
- **WHEN** user runs `fleet freight:done <vessel> "deployment"`
- **THEN** Fleet exits with error "No tasks matching 'deployment'"
- **AND** suggests running `fleet freight:list <vessel>` to see all tasks
- **AND** does not modify FREIGHT.md

#### Scenario: Search expression is case-insensitive
- **GIVEN** a vessel has FREIGHT.md with task "- [ ] Update API documentation"
- **WHEN** user runs `fleet freight:done <vessel> "api doc"`
- **THEN** Fleet matches the task (case-insensitive)
- **AND** marks it as done

### Requirement: Interactive Freight Mode
Fleet MUST provide an interactive mode for browsing and managing freight when no action is specified.

#### Scenario: Enter interactive mode
- **GIVEN** a vessel has FREIGHT.md with tasks
- **WHEN** user runs freight command with vessel but no action
- **THEN** Fleet enters interactive mode
- **AND** displays numbered task list
- **AND** shows action menu (mark in-progress, mark done, remove, quit)
- **AND** accepts user input for task selection and action

#### Scenario: Interactive state change
- **GIVEN** interactive mode is active
- **AND** user selects task ID 4
- **WHEN** user chooses "mark as in-progress"
- **THEN** Fleet updates task 4 state to `[~]` in FREIGHT.md
- **AND** refreshes display showing updated state
- **AND** returns to action menu

#### Scenario: Exit interactive mode
- **GIVEN** interactive mode is active
- **WHEN** user selects quit or presses Ctrl+C
- **THEN** Fleet exits cleanly without error
- **AND** reports number of changes made

### Requirement: FREIGHT.md Format Compliance
Fleet MUST read and write FREIGHT.md files using GitHub-flavored markdown checkbox syntax, extended with `[~]` for in-progress state.

#### Scenario: Parse markdown checkboxes
- **GIVEN** FREIGHT.md contains lines: `- [ ] Task A`, `- [~] Task B`, `- [x] Task C`
- **WHEN** Fleet parses the file
- **THEN** Task A is recognized as open
- **AND** Task B is recognized as in-progress
- **AND** Task C is recognized as done

#### Scenario: Preserve non-checkbox content
- **GIVEN** FREIGHT.md contains headings, notes, and blank lines
- **WHEN** Fleet performs any operation (load, state change, unload)
- **THEN** non-checkbox lines remain untouched in position and content
- **AND** only checkbox lines are recognized as freight items

#### Scenario: Atomic file updates
- **GIVEN** Fleet is updating FREIGHT.md
- **WHEN** write operation occurs
- **THEN** Fleet writes to temporary file first
- **AND** atomically renames to FREIGHT.md
- **AND** preserves file permissions and ownership
- **AND** handles write errors without corrupting original file

### Requirement: Chronological Ordering Preservation
Fleet MUST maintain task insertion order throughout all operations, regardless of state transitions.

#### Scenario: State change preserves position
- **GIVEN** FREIGHT.md has tasks in order: Task1 (line 3), Task2 (line 4), Task3 (line 5)
- **WHEN** Task2 is marked done
- **THEN** order remains: Task1 (line 3), Task2-done (line 4), Task3 (line 5)
- **AND** Task2 does not move to end of file

#### Scenario: New tasks append to end
- **GIVEN** FREIGHT.md has 8 existing tasks
- **WHEN** new task is loaded
- **THEN** new task is added after line 8 (as line 9)
- **AND** existing task order is unchanged

### Requirement: Help Documentation
Fleet MUST provide comprehensive help text for freight commands explaining markdown format and nvim plugin compatibility.

#### Scenario: Display freight help
- **WHEN** user runs `fleet help freight`
- **THEN** Fleet displays command overview
- **AND** shows syntax for each subcommand
- **AND** includes examples for common workflows
- **AND** mentions nvim plugin compatibility (checkmate.nvim, mkdx, toggle-checkbox.nvim)
- **AND** references FREIGHT.md format specification
