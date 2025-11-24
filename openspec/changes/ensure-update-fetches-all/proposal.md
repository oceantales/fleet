# Proposal: Ensure update fetches every vessel

## Problem
`fleet update` currently fetches from `origin` only after confirming a vessel is perfectly clean. Dirty vessels get skipped before any network sync, leaving their remotes stale and preventing other commands (like `status`) from knowing how far behind they are without a separate fetch.

## Desired Outcome
Adjust `fleet update` so that every present repository fetches remote refs before any cleanliness gate. Rebase behavior stays the same (only clean vessels rebase), but dirty vessels still benefit from freshly fetched refs.

## Scope
- Update command requirement/spec to mandate fetching for all present vessels.
- Implementation that fetches before the clean check, while preserving skip logic for missing repos or after failed fetches.
- Minimal logging updates if needed.

## Out of Scope
- Changes to how `status` or other commands trigger fetches.
- Altering rebase logic beyond the fetch ordering.
