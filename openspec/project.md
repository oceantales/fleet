# Project Context

## Purpose
Build **Fleet**, a lightweight Node.js CLI that lets developers manage multiple git repositories (“vessels”) from a single manifest-driven workflow. The first release focuses on discovery of fleet manifests, cloning missing repos, summarising git status, and rebasing clean branches.

## Tech Stack
- Node.js CLI (ESM or modern TypeScript compiled to Node 18+ target)
- npm for distribution (`@oceantales/fleet`)
- Git CLI integration via child processes

## Project Conventions

### Code Style
- Prefer TypeScript for CLI entry point and modules; use ESLint + Prettier defaults when tooling is introduced.
- Keep dependencies minimal to preserve a fast global install.

### Architecture Patterns
- Manifest loader module responsible for disk discovery, YAML parsing, include resolution, and validation.
- Command handlers (`checkout`, `status`, `update`) operate on an in-memory fleet model shared across commands.
- Git operations executed through thin wrappers around `git` subprocesses to stay portable.

### Testing Strategy
- Unit tests for manifest parsing, include handling, and error cases.
- Integration-style tests using temporary directories and git fixtures for each command.
- Smoke test that `npm link` (or equivalent) exposes the `fleet` binary.

### Git Workflow
- Use trunk-based flow with short-lived feature branches (`feature/<slug>`). Rebase before merging.
- Conventional Commits (`feat:`, `fix:`, `docs:`, etc.) to streamline versioning and changelog generation.

## Domain Context
- Fleet terminology: a git repository is a “vessel”; manifests may include other manifests for context layering (e.g., personal vs. work vessels).
- Default branch for vessels is `main` unless explicitly overridden.
- Configuration discovery order: local `.fleet.yml`, then `$HOME/.config/fleet/fleet.yml`.

## Important Constraints
- CLI must remain lightweight (<10 direct runtime dependencies) to keep global install fast.
- Commands should avoid destructive git actions; never force push or reset without explicit future requirements.
- Support macOS, Linux, and Windows environments with git installed.

## External Dependencies
- Git (system executable) for clone, status, fetch, and rebase operations.
- npm registry for publishing and distributing `@oceantales/fleet`.
