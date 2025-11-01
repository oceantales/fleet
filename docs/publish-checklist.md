# Fleet Publish Checklist

1. Update version in `package.json` following semver (`npm version <major|minor|patch>` is recommended).
2. Update `CHANGELOG.md` with a short summary:
   - Example snippet:
     - `## v0.1.0`
       - `Initial Fleet CLI release with checkout, status, and update commands.`
3. Run the full test suite:
   - `npm test`
4. Perform a dry run publish to verify the package contents:
   - `npm publish --access public --dry-run`
5. Publish the package:
   - `npm publish --access public`
6. Tag the release in git and push tags to origin.
7. Update documentation or release notes if additional guidance is needed.
