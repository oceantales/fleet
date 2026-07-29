import { access, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';

const STUB_CONTENT = `# Fleet manifest template\n#\n# Uncomment and customize the example vessel below to chart your first voyage.\n# To include additional manifests, uncomment the 'includes' section.\n\n# includes:\n#   - ../team/fleet.yml  # Optional: reference shared manifests\n\n# vessels:\n#   - name: example-app            # Required unique vessel name\n#     remote: git@github.com:your-org/example-app.git  # Required git remote URL\n#     # target: ~/Projects/example-app                 # Optional; defaults to ./example-app next to this manifest\n#     # branch: main                # Optional: defaults to main when omitted\n#     # shadow: true                # Optional: fold away from routine status only\n#     # description: Service description or ownership info\n`;

export async function initFleetManifest({ cwd = process.cwd() } = {}) {
  const manifestPath = path.resolve(cwd, '.fleet.yml');

  try {
    await access(manifestPath, constants.F_OK);
    console.warn(`[skip] .fleet.yml already exists at ${manifestPath}`);
    return false;
  } catch {
    // file does not exist; proceed
  }

  try {
    await writeFile(manifestPath, STUB_CONTENT, { encoding: 'utf8', flag: 'wx' });
    console.log(`[init] Created .fleet.yml at ${manifestPath}`);
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') {
      console.warn(`[skip] .fleet.yml already exists at ${manifestPath}`);
      return false;
    }
    console.error(`[error] Failed to write .fleet.yml: ${error.message}`);
    throw error;
  }
}
