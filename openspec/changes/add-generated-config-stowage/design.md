# Design: Stow the Crew Repo's Generated Assistant Configs

## Context

Everything muster writes into a crew repo, and what it is:

| Site | Path | Nature |
|---|---|---|
| `muster.js:765-766` | `config/opencode.json`, `config/claude-settings.json` | stage (a): compiled from `config/agents.json`, baseline only — deterministic |
| `muster.js:951-952` | `apps/<vessel>/config/opencode.json`, `apps/<vessel>/config/claude-settings.json` | stage (b): compiled with topology — manifest- **and** path-dependent |
| `muster.js:674,695` | the same stage (a) paths | legacy fallback: topology merged **in place** into the versioned file |
| `muster.js:1468` | `apps/<vessel>/AGENTS.<hostname>.md` | host render — already excluded via `**/AGENTS.*.md` |
| `muster.js:1513` | `apps/<vessel>/AGENTS.md` | `--fit-out` stub only; author-owned thereafter |

Author-owned files sit in the same directories as their own output: `config/agents.json` beside
stage (a), `apps/<vessel>/config/agents.json` and `apps/<vessel>/config/blocks/hosts/*.md`
beside stage (b). Directory-level rules are therefore unavailable, exactly as they are for
assistant directories in `add-gitignore-stowage`.

## Goals / Non-Goals

- Goals: stop shared-repo churn from per-member compilation; make the source/output split
  explicit in the tree; keep the region identical for every member regardless of which vessels
  they hold.
- Non-Goals: changing what the compiler emits; removing absolute paths from topology output;
  fixing the legacy in-place mutation; pruning stale `apps/<vessel>/config/` directories for
  abandoned vessels (backlog task-14, task-6).

## Decisions

**Patterns, not paths, for the per-vessel rules.**
`add-gitignore-stowage` anchors and escapes every path fleet derives, precisely because those
were exact paths masquerading as patterns. Here the opposite is required: `/apps/*/config/opencode.json`
must stay a glob. Enumerating `/apps/api/config/opencode.json` per acquired vessel would make
the region a function of the individual's manifest — the very churn being removed, relocated
from the config files into `.gitignore`. So `buildStowageRules()` needs a third input class,
`generatedPatterns`, emitted verbatim like `crew.excludes` but originating from fleet rather
than the operator.

**Conditioned on `config/agents.json` existing, not on composition succeeding.**
Composition is disabled when either `agents.json` is absent *or* the crew root is underivable
from configured crew paths. The second condition depends on the individual's manifest, so
keying the rules on it would let two members render different regions. `agents.json` presence
is a versioned fact — identical for everyone with the repo checked out — and it is the honest
question anyway: if that file exists, these outputs are compiled from it and are build
artifacts; if it does not, they are hand-maintained sources and must stay versioned.

**Stage (a) is ignored even though it does not churn.**
Baseline compilation is byte-stable across members, and the crew repos confirm it: the observed
conflicts are entirely in stage (b). Stage (a) alone would not have forced this change. It is
included for one reason — it is the compiled form of `config/agents.json`, and a compiled form
tracked beside its source invites exactly the question of which one to edit. The comment at
`muster.js:757-760` calls these files "a human-readable reference and fallback cargo sources";
the reference role survives untracked, and the fallback role is served by regenerating them.

Stowing them also happens to close the latent legacy-fallback hazard below, but that is a side
effect, not a justification — nobody has hit it.

**Fleet reports, it does not untrack.**
`.gitignore` has no effect on tracked files, so the churn continues until `git rm --cached`
runs. That is a one-time change to the shared repo, correct to do once and commit, and wrong to
do automatically on every member's machine — it would show up as a staged deletion in someone's
working tree without their asking. Muster reports it and names the command.

**Interaction with the hidden-path report.**
`add-gitignore-stowage` warns about paths the region hides that fleet did not create. Compiled
configs *are* fleet-created, so they must be registered as such — otherwise every muster warns
about the four files it just wrote. The generated-artifact set feeds both the rule builder and
the report's ownership check.

## Rendered addition to the crew vessel's region

```gitignore
# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit
/AGENTS.md
…
**/AGENTS.*.md
/config/opencode.json
/config/claude-settings.json
/apps/*/config/opencode.json
/apps/*/config/claude-settings.json
# FLEET:STOWAGE:END
```

Only the crew vessel gets these; an ordinary vessel has no `config/agents.json` and no
`apps/` tree.

## Risks / Trade-offs

- **Fresh clone has no compiled configs until the first muster.** Acceptable: muster writes
  stage (a) before anything reads it, and stage (b) before symlinking it as cargo. The gap only
  matters if composition is disabled on that machine, in which case `agents.json` is absent and
  no rule was emitted in the first place.
- **A member on the legacy path loses their in-place topology edits on the next compose run.**
  This is already true today; ignoring the files only stops those edits reaching everyone else.
- **The legacy in-place mutation remains, latent.** `muster.js:657-695` merges machine-specific
  absolute paths into what is nominally a shared template. It requires composition to be
  disabled, which no crew repo in use does, so it has never been observed. Stowing the output
  contains it without fixing it; a future change could make the legacy flow write to a generated
  location rather than mutating its own source, if the path is ever exercised.
