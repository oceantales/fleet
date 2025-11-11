# Fleet CLI

Fleet is a lightweight command-line tool for keeping an overview of your git repositories—your fleet of boats. Install it globally to clone, inspect, and update every repository defined in a Fleet manifest.

```bash
npm install -g @oceantales/fleet
```

## Quick Start

1. Create a manifest in your workspace:

   ```bash
   fleet init
   ```

   Edit the generated `.fleet.yml` stub or replace it with your own manifest:

   ```yaml
   # .fleet.yml
   boats:
     - name: ocean-app
       remote: git@github.com:oceantales/ocean-app.git
       target: ~/Projects/work/ocean-app
     - name: docs-site
       remote: git@github.com:oceantales/docs-site.git
       target: ~/Projects/work/docs-site
       description: Documentation portal
   ```

2. (Optional) Layer additional manifests—for example, personal vs. work fleets:

   ```yaml
   # ~/.config/fleet/fleet.yml
   includes:
     - ~/work/team/fleet.yml
   boats:
     - name: personal-blog
       remote: git@github.com:username/blog.git
       target: ~/Projects/personal/blog
   ```

3. Add repositories as you go:

   ```bash
   fleet add git@github.com:oceantales/new-service.git new-service "Internal API gateway"
   ```

4. Run Fleet commands from any workspace:

   ```bash
   fleet checkout       # Clone missing boats into their configured targets
   fleet status         # Actionable status summary per boat (-v for all boats)
   fleet update         # Rebase clean branches onto their origin counterpart
   fleet push           # Push clean branches that are ahead of origin
   ```

By default Fleet looks for `.fleet.yml` in the current directory. If not found, it falls back to `~/.config/fleet/fleet.yml`.

## Commands

- `fleet init` — scaffolds a commented `.fleet.yml` manifest in the current directory.
- `fleet add <remote> [name] [description]` — appends a new boat to the nearest manifest, inferring the name/target when omitted.
- `fleet checkout` — clones all boats that are not yet present at their configured targets.
- `fleet status` — prints bold, color-coded lines for each boat that needs attention (missing, dirty, out-of-sync). Pass `-v|--verbose` to show every boat and `--show-rebase` to highlight branches not rebased onto `origin/main`.
- `fleet update` — fetches and rebases clean boats onto their remote branch, skipping dirty or missing repositories with warnings.
- `fleet push` — fetches `origin` and pushes each clean boat whose branch is ahead of `origin/<branch>`, skipping dirty, missing, or in-sync boats.

## Development

Install dependencies and run the test suite:

```bash
npm install
npm test
```

Use `npm link` during development to test the global executable locally:

```bash
npm link
fleet status
```

Keep dependencies minimal so that global installs stay fast. The CLI relies on the system `git` executable; ensure it is available on your PATH.
