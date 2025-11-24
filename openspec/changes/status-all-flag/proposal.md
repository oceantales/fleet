# Proposal: Rename status verbose flag to --all/-a

## Problem
The new default `fleet status` output hides clean vessels unless the user passes `-v|--verbose`, but "verbose" no longer matches the behavior (show all vessels). Users have asked for a flag that clearly indicates "show all vessels", and `git status` uses `-a` similarly.

## Desired Outcome
Rename the option to `-a|--all`, update help text/docs/specs accordingly, and keep behavior identical (just a new flag name). No runtime change beyond recognizing the new option and warning/erroring for the old alias if necessary.

## Scope
- Spec update referencing the new flag name.
- CLI option parsing and usage/help text updates.
- Documentation adjustments.

## Out of Scope
- Additional filtering features or alternative output formats.
- Introducing long-term support for the `-v` alias.
