## 1. Specification
- [ ] 1.1 Add MODIFIED requirement for `fleet acquire` covering `--fleet <path>` include behavior and validation.

## 2. Implementation
- [ ] 2.1 Extend CLI parsing to accept `--fleet <path>`.
- [ ] 2.2 Update acquire command to append include entry (resolving directory to `.fleet.yml`) and reject duplicates/missing files.
- [ ] 2.3 Keep vessel acquisition code path unchanged when flag absent; ensure mutual exclusivity between `--fleet` and vessel args.

## 3. Tests
- [ ] 3.1 Add tests for including a sub-fleet via `--fleet` (success, duplicate include, missing file, directory resolution).
- [ ] 3.2 Confirm legacy acquire scenarios still pass.

## 4. Docs
- [ ] 4.1 Update README command description/examples for `--fleet`.
- [ ] 4.2 Update manifest format docs to mention includes and new option.
