import { mkdtemp, writeFile, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function createBacklogStubScript() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fleet-backlog-stub-'));
  const binPath = path.join(dir, 'backlog-stub.sh');

  const script = `#!/bin/sh
if [ -n "$BACKLOG_STUB_LOG" ]; then
  {
    printf 'args:%s\\n' "$*"
    printf 'cwd:%s\\n' "$(pwd)"
  } > "$BACKLOG_STUB_LOG"
fi

if [ -n "$BACKLOG_STUB_STDOUT" ]; then
  printf '%s\\n' "$BACKLOG_STUB_STDOUT"
fi

if [ -n "$BACKLOG_STUB_STDERR" ]; then
  >&2 printf '%s\\n' "$BACKLOG_STUB_STDERR"
fi

exit_code=0
if [ -n "$BACKLOG_STUB_EXIT" ]; then
  exit_code="$BACKLOG_STUB_EXIT"
fi
exit "$exit_code"
`;

  await writeFile(binPath, script, { mode: 0o755 });
  await chmod(binPath, 0o755);
  return { binPath };
}
