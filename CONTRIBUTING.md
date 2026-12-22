# Contributing to Fleet

Thanks for your interest in improving the Fleet CLI! Contributions of all sizes are welcome—from typo fixes to new capabilities.

## Getting Started

1. Fork the repository and clone your fork locally.
2. Install dependencies with `npm install` (Node.js 18+ and Git are required).
3. Run `npm test` to ensure everything passes before you start.
4. If you work with a coding agent, copy `AGENTS.md.sample` to `AGENTS.md` or use your own. Git ignores `AGENTS.md` and `CLAUDE.md`, so your setup stays local.

## Making Changes

- Keep pull requests focused; smaller changes are reviewed faster.
- Add or update tests that cover your changes.
- Follow the existing code style (ESM modules, async/await, minimal dependencies).
- Update documentation (README, CHANGELOG, specs) when behavior changes.

## Commit Messages

Use clear, descriptive commit messages. Reference related issues when applicable (e.g., `Fixes #42`).

## Reporting Issues

If you find a bug or need help, open an issue at [GitHub Issues](https://github.com/oceantales/fleet/issues) with:
- Steps to reproduce
- Expected vs. actual behavior
- Environment details (OS, Node.js version, Git version)

## Code of Conduct

By participating you agree to follow the [Code of Conduct](./CODE_OF_CONDUCT.md). Please report unacceptable behavior to maintainers via the contact listed there.

Happy sailing! ⛵️
