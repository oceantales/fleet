> Written after the implementation to record the decision.

## Why

`fleet update` carried code for a `postUpdate` hook per vessel that has never run since it was added in `bd590f0` (v1.5.0). The manifest parser builds vessels from a fixed list of fields and drops `postUpdate`, so a manifest that sets it loads without a warning and nothing happens. The block would also have failed: it called `require` in an ES module. Keeping it suggests a feature that does not exist.

## What Changes

- Remove the `postUpdate` block from `src/commands/update.js`.

## Capabilities

### New Capabilities

### Modified Capabilities

None: no requirement ever described `postUpdate` and observable behaviour does not change, so the change sets `skip_specs`.

## Impact

- Code: `src/commands/update.js`
- No manifest is affected, because the field never had an effect.

## Alternatives

- **Repair the hook.** Rejected: there is no known need for commands after `fleet update`. The hook was meant for rebuilding plugins; if that need returns, it should follow the format of `crew.hooks`.

## Non-Goals

- Rejecting `postUpdate` in manifests. Unknown vessel keys are ignored, as before.
