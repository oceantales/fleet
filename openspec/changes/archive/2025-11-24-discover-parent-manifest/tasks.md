1. Update the Fleet Configuration Discovery requirement to state that Fleet searches parent directories for `.fleet.yml` before falling back to the user config.
2. Implement upward traversal in `FleetConfigLoader.resolveRootManifest`, ensuring it stops at filesystem root and still honors the home fallback.
3. Add tests demonstrating that running from a nested directory loads the ancestor manifest while still preferring an exact `.fleet.yml` when present.
4. Run the existing test suite.
