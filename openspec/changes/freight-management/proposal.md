# Proposal: Add freight management for per-boat TODOs

## Summary
Introduce a `fleet freight` command to manage TODO items (called "freight" in Fleet's nautical terminology) across repositories. The feature enables quick addition and management of task notes in the correct repository, persisted as markdown files within each boat for direct access by developers, AI assistants, and tooling.

## Problem
Fleet users frequently need to track TODOs and task notes across multiple repositories. Currently, there's no centralized way to:
- Quickly add a TODO to the correct repository without switching contexts
- View pending tasks across the fleet
- Maintain TODOs in a format accessible to both humans and tools (editors, AI assistants, language servers)

Users resort to external task managers, scattered notes, or manual navigation between repositories, breaking workflow continuity.

## Goals
1. Enable fast, non-interactive TODO addition with clear command structure
2. Support interactive mode for browsing and managing freight
3. Persist freight in-repository as `FREIGHT.md` for direct access by editors, plugins, and AI tools
4. Use markdown checkbox format (`[ ]`, `[~]`, `[x]`) for state tracking (open, in-progress, done)
5. Leverage standard markdown conventions to enable existing nvim plugins (checkmate.nvim, mkdx, toggle-checkbox.nvim) to work seamlessly
6. Maintain chronological ordering: preserve insertion order when tasks change state
7. Provide clear visual distinction between TODO lines and supplementary content (notes, headings)

## Non-Goals
- Complex priority systems, labels, or tags (keeping it lightweight)
- Advanced dependencies or task hierarchies
- Time tracking or effort estimation
- Integration with external task management systems (Jira, GitHub Issues, etc.)
- Automated TODO extraction from code comments
- Custom sorting (alphabetical, priority-based, etc.)

## Acceptance Criteria
- [ ] `fleet freight:load [boat] <task>` adds a new TODO to the specified boat's FREIGHT.md
- [ ] When PWD is a boat target directory, `[boat]` parameter is optional (auto-detected)
- [ ] When PWD is not a boat directory, `<boat>` parameter is required
- [ ] `fleet freight:show [boat]` displays all tasks for specified boat in chronological order
- [ ] `fleet freight:show --all` displays freight from all boats
- [ ] `fleet freight:show` without boat or --all uses PWD boat if available, otherwise errors
- [ ] `fleet freight:progress [boat] <id>` marks task as in-progress
- [ ] `fleet freight:done [boat] <id>` marks task as done
- [ ] `fleet freight:unload [boat] <id>` removes task from FREIGHT.md
- [ ] `fleet freight [boat]` launches interactive mode (Enquirer prompts)
- [ ] `fleet freight` without boat prompts for boat selection interactively (Enquirer)
- [ ] Task identification supports both line numbers and search expressions
- [ ] Search expression matching is case-insensitive
- [ ] Search expression matching single line uses that task automatically
- [ ] Search expression matching multiple lines falls back to interactive selection (Enquirer)
- [ ] FREIGHT.md uses GitHub-flavored markdown with `- [ ]` (open), `- [~]` (in-progress), `- [x]` (done)
- [ ] Non-checkbox lines (headings, notes, blank lines) are preserved but not treated as tasks
- [ ] Commands support state transitions while preserving chronological order
- [ ] File writes use atomic operations (temp file + rename)
- [ ] Freight files are created if missing with plain flat list (no headlines by default)
- [ ] Help documentation explains markdown format and nvim plugin compatibility
- [ ] Chronological display: tasks remain in insertion order regardless of state changes

## Command Syntax (Selected: Subcommand Pattern)

Freight commands use colon-separated subcommands following the pattern `fleet [command]:[action] [target] [details...]`, consistent with Fleet's command flow:

```bash
# Non-interactive commands
fleet freight:load [boat] <task>            # Add new task
fleet freight:show [boat]                   # Show tasks for specific boat
fleet freight:show --all                    # Show tasks from all boats
fleet freight:progress [boat] <id>          # Mark task in-progress
fleet freight:done [boat] <id>              # Mark task done
fleet freight:unload [boat] <id>            # Remove task

# Interactive mode
fleet freight [boat]                        # Interactive mode for specified boat
fleet freight                               # Prompt to select boat, then enter interactive
```

**Notation conventions** (consistent with Fleet CLI):
- `<>` angle brackets = required parameter
- `[]` square brackets = optional parameter

**Boat auto-detection** (like `git`):
When PWD is a boat target directory, `[boat]` parameter is optional and will be auto-detected:
```bash
# Inside /path/to/ocean-app (a boat target)
fleet freight:show                          # ✅ Auto-detects ocean-app
fleet freight:load "Fix auth bug"           # ✅ Auto-detects ocean-app
fleet freight:done 5                        # ✅ Auto-detects ocean-app

# Outside any boat directory
fleet freight:show                          # ❌ Error: "Not in a boat directory. Specify <boat> or use --all"
fleet freight:show ocean-app                # ✅ Explicit boat name
fleet freight:show --all                    # ✅ Show all boats
```

**Command naming rationale**:
- `freight:show` (not `freight:list`) avoids ambiguity: "show" clearly means "display freight content for boat(s)", while "list" could imply "list all boats"
- Boat parameter optional when PWD is a boat directory: consistent with git's behavior (auto-detect repo context)

### Task Identification with `<id>`
Commands accept either **line numbers** or **search expressions** for `<id>`:

**Line number**:
```bash
fleet freight:done ocean-app 5              # Marks task on line 5
```

**Search expression**:
```bash
fleet freight:done ocean-app "user auth"    # Case-insensitive search
```
- If matches **single task** → uses that task automatically
- If matches **multiple tasks** → fallback to interactive selection (Enquirer autocomplete)
- If matches **zero tasks** → error message with suggestion
- **Case-insensitive** by default

**Rationale**: Subcommand pattern provides clear command boundaries, fits Fleet's `fleet [command] [target] [details]` flow, and enables simple shell completion.

## Storage Format: FREIGHT.md

### File Structure
```markdown
# Freight for ocean-app

## Open
- [ ] Implement user authentication flow
- [ ] Add error logging middleware

## In Progress
- [~] Refactor database connection pooling

## Done
- [x] Set up CI/CD pipeline
- [x] Configure ESLint rules

Notes and additional context can be added anywhere without the checkbox syntax.
These lines are preserved but not treated as tasks.
```

**Alternative**: Flat structure without sections
```markdown
# Freight for ocean-app

- [ ] Implement user authentication flow
- [ ] Add error logging middleware
- [~] Refactor database connection pooling
- [x] Set up CI/CD pipeline
- [x] Configure ESLint rules

Notes and context lines without checkboxes are preserved.
```

**Selected approach**: Flat structure for simplicity. By default, generated FREIGHT.md files contain only the plain list without headlines or surrounding notes. Users may add headings and notes manually if desired, which will be preserved.

### Markdown Format Rationale
- Standard GitHub-flavored markdown (`- [ ]`, `- [x]`) is widely recognized
- Adding `- [~]` for in-progress is a natural extension
- Compatible with: checkmate.nvim, render-markdown.nvim, mkdx, toggle-checkbox.nvim
- Human-readable without any tooling
- No special parser requirements

## Chronological Ordering
Tasks are displayed in the order they were added, regardless of state. When a task's state changes from `[ ]` to `[~]` to `[x]`, its position in the file is **preserved**. This maintains historical context and prevents tasks from jumping around during updates.

Example: If task #3 is marked done, it stays as the 3rd item:
```markdown
- [ ] Task 1 (added first)
- [~] Task 2 (added second)
- [x] Task 3 (added third, now done)
- [ ] Task 4 (added fourth)
```

## Scope
- New `freight` command with subcommands (exact syntax per chosen alternative)
- Interactive mode when no action specified
- Markdown parser for reading/writing FREIGHT.md files (respecting existing content)
- State management for the three states using checkbox syntax
- Chronological ordering preservation across state changes
- CLI output formatting for list views
- Documentation covering format, usage, and tool integration

## Out of Scope
- Graphical interfaces or web dashboards
- Synchronization with external task systems
- Multi-boat task dependencies
- Task templates or recurring tasks
- Due dates, reminders, or notifications
- Migration from other TODO formats (users can manually convert)
- Full TODO.txt format support (we're using a simpler markdown convention)
- Custom sorting options

## Related Work
- TODO.txt format: Simple priority-based format, but less markdown-native
- GitHub Issues: Full-featured but external to repositories
- TaskWarrior: Powerful but complex, requires dedicated database
- VimWiki/Obsidian: Rich personal knowledge bases, heavier than needed

## Decisions Made

1. **Command syntax**: Subcommand pattern with colons (`fleet freight:load`, `fleet freight:show`)
   - Fits Fleet's command flow pattern
   - Clear command boundaries for shell completion
   - `freight:show` (not `list`) avoids ambiguity between "list boats" vs "show freight"

2. **Interactive mode**: **Enquirer** (npm package)
   - Only **1 npm dependency** (ansi-colors)
   - Built-in fuzzy search/autocomplete (no system fzf required)
   - Loads in ~4ms (vs Inquirer's ~120ms)
   - Used by: eslint, webpack, yarn, Cypress, Google Lighthouse, AWS Amplify
   - Cross-platform compatibility (no "fzf not installed" errors on Windows)

3. **No-boat behavior**: Auto-detect from PWD or prompt
   - When PWD is a boat target → auto-detect boat (like git)
   - When PWD is not a boat → require explicit boat or `--all`
   - `fleet freight` without boat → Enquirer prompt for boat selection (interactive mode)
   - `fleet freight:show [boat]` → show specific boat or auto-detect from PWD
   - `fleet freight:show --all` → aggregate view across all boats

4. **Unload command**: Yes, explicit `freight:unload` subcommand included

5. **File structure**: Flat list without headlines by default
   - Users can manually add headings/notes which will be preserved

6. **Task identification**: Line numbers with search expression support
   - Single match → use automatically
   - Multiple matches → fallback to Enquirer AutoComplete prompt
   - **Case-insensitive** by default

7. **File operations**: Atomic writes only (temp file + rename)
   - No file locking dependency
   - Simple, cross-platform, minimal dependencies
   - Acceptable trade-off: last-write-wins on rare concurrent edits
