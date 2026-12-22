## 1. Implementation
- [x] 1.1 Parse and validate `crew.hooks`, expose the root hook and the skipped ones
- [x] 1.2 Run the hook in `src/lib/hooks.js`
- [x] 1.3 Call it from `muster`, `checkout --muster` and `acquire --checkout --muster`

## 2. Tests
- [x] 2.1 Cover the hook in `test/hooks.test.js`
- [x] 2.2 Cover that rewriting a manifest keeps `crew.hooks`
- [x] 2.3 Run the test suite

## 3. Documentation
- [x] 3.1 README, crew provisioning guide, `--help` and CHANGELOG
- [x] 3.2 Fleet skill (`skill/fleet`)

## 4. Completion
- [x] 4.1 Archive the change (`openspec archive add-post-muster-hook --skip-specs`)
