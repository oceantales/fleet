## 1. Specification
- [x] 1.1 Add MODIFIED requirement covering scoped status by vessel/sub-fleet/path.

## 2. Implementation
- [x] 2.1 Parse optional status target argument (name or path).
- [x] 2.2 Resolve to vessel match or manifest match; build scoped vessel list (include descendants for manifest).
- [x] 2.3 Error clearly on no match.

## 3. Tests
- [x] 3.1 Add tests for vessel-only, sub-fleet (named include), path to manifest/dir, and no-match.

## 4. Docs
- [x] 4.1 Update README/CLI help to describe scoped status.
