# Summary
Ship the first version of the Fleet CLI as a globally installable npm package that reads fleet manifests and automates cloning, status reporting, and updating for a user’s git repositories (“vessels” in Fleet terminology).

# Background
- Engineers manage multiple git projects but rely on ad-hoc scripts and manual workflows.
- A cohesive CLI improves visibility into repository health and reduces onboarding friction.
- Fleet names each tracked repository a “vessel,” reinforcing the nautical theme across commands and output.

# Problem
- There is no Fleet CLI executable that understands a shared manifest format, forcing users to track repos individually.
- Without a distributable npm package, teams cannot standardize on a lightweight tool for managing their “fleet” of repositories.

# Goals
- Deliver an npm package `@oceantales/fleet` that provides a `fleet` command when installed globally.
- Implement configuration discovery that prefers a local `.fleet.yml` and falls back to `$HOME/.config/fleet/fleet.yml`, with clear errors if neither exists.
- Support manifests that list vessels with required metadata, per-vessel target directories, optional descriptions, default branches, and include files for layering context-specific manifests (e.g., personal vs. work fleets).
- Provide `fleet checkout`, `fleet status`, and `fleet update` commands that operate on all vessels, handling missing clones and dirty working trees gracefully.
- Add an `init` command that scaffolds a commented `.fleet.yml` manifest stub in the current directory without overwriting existing manifests.

# Non-Goals
- Adding advanced git automation beyond checkout, status, and rebase-based update flows.
- Building a GUI or web dashboard; this change focuses on the CLI experience.
- Integrating secret management or credential helpers; rely on existing git authentication flows.

# Acceptance Criteria
- Installing `npm i -g @oceantales/fleet` exposes a runnable `fleet` executable on the PATH.
- Running any Fleet command loads configuration from the local manifest when present, otherwise from `$HOME/.config/fleet/fleet.yml`, and exits with a descriptive error if both are missing.
- Fleet validates manifests: vessels require name, remote, and target; branch defaults to `main`; duplicate vessel names across includes fail with actionable messaging; and includes enable separate context files without re-declaring vessels twice.
- `fleet checkout` clones all missing vessels into their configured target directories without touching existing clones.
- `fleet status` emits one-line summaries showing branch, clean/dirty state, and flags unstaged changes or missing repositories at each vessel’s target path.
- `fleet update` rebases clean vessels onto their remote branch from each target path, aborting and warning when conflicts occur, and skipping dirty or missing vessels with warnings.
- `fleet init` creates a commented `.fleet.yml` stub in the current working directory, guiding users on includes and vessel metadata without overwriting existing manifests.
- `openspec validate add-fleet-cli --strict` passes.

# Rollout & Monitoring
- Initial rollout is the npm publish of `@oceantales/fleet`; include a dry-run publish checklist and README quickstart in the implementation tasks.
- Future monitoring (e.g., optional telemetry, update notifications) will be addressed in follow-up changes once CLI usage patterns emerge.

# References
- **User Prompt**
  > Please create an openspec change for the main feature of this new repository: we want to create a lightweight npm package `fleet` (that, once finished, can be installed via `npm i -g @oceantales/fleet`). The purpose of `fleet` is keeping an overview of one's projects and tools (= git repositories).
  >
  > `fleet` shall check the current working dir for a `.fleet.yml` and use it if present, otherwise look at the most conventional standard location (probably ~/.config/fleet/fleet.yml).
  >
  > The config file shall contain a list of repo names, each with a name, a git remote url, an optional description and an optional branch (default: `main`).
  >
  > The config file shall also allow including other config files, so that for example the user ~/.config/fleet/fleet.yml includes a work-related fleet.yml with team-shared work projects.
  >
  > The `fleet` shall support various commands, like `checkout` to clone all repositories that are not cloned yet, or `status` to get an overview on each repo (or, in fleet terminology, "vessel"): branch checkout out and a summary of the git status (ideally one line per repo). The `update` command shall update all currently checkout branches (rebase on their origin branches) unless there are local changes – in those cases just print an appropriate warning in the output summary of the ocmmand.
  >
  > Please create a comprehensive openspec change (if you find it useful you could also create one general openspec change and one for each of the mentioned commands).
