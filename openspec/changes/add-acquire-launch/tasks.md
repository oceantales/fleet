## 1. Implementation
- [ ] 1.1 Add `--launch` flag to fleet acquire CLI
- [ ] 1.2 Add `--provider` flag (gitlab|github)
- [ ] 1.3 Add `--private`/`--public` flags for visibility
- [ ] 1.4 Add support for env vars: FLEET_DEFAULT_PROVIDER, FLEET_DEFAULT_VISIBILITY, FLEET_DEFAULT_BRANCH
- [ ] 1.5 Implement local repo creation (git init)
- [ ] 1.6 Implement remote repo creation via glab
- [ ] 1.7 Implement remote repo creation via gh CLI
- [ ] 1.8 Wire into acquireVessel to add to manifest after creation

## 2. Testing
- [ ] 2.1 Test local-only creation
- [ ] 2.2 Test GitLab creation with glab
- [ ] 2.3 Test GitHub creation with gh
- [ ] 2.4 Test env var defaults
- [ ] 2.5 Test error handling when glab/gh not installed
