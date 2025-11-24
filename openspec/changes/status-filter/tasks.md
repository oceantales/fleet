## 1. Specification
- [x] 1.1 Add MODIFIED requirement covering scoped status by vessel/sub-fleet/path.

## 2. Implementation
- [ ] 2.1 Parse optional status target argument (name or path).
- [ ] 2.2 Resolve to vessel match or manifest match; build scoped vessel list (include descendants for manifest).
- [ ] 2.3 Error clearly on no match.

## 3. Tests
- [ ] 3.1 Add tests for vessel-only, sub-fleet (named include), path to manifest/dir, and no-match.

## 4. Docs
- [ ] 4.1 Update README/CLI help to describe scoped status.
