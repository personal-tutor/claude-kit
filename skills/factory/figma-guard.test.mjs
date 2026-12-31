import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

const guard = (tool) =>
  spawnSync(process.execPath, [join(import.meta.dirname, 'figma-guard.mjs')], {
    encoding: 'utf8',
    input: JSON.stringify({ tool_name: tool }),
  });

test('a tool that reads the design passes', () => {
  for (const tool of ['get_design_context', 'get_screenshot', 'get_variable_defs', 'get_metadata']) {
    assert.equal(guard(`mcp__figma__${tool}`).status, 0, tool);
  }
});

test('a tool that writes, or one that is not known yet, is blocked', () => {
  for (const tool of ['use_figma', 'send_code_to_figma', 'whoami', 'download_assets', 'a_new_tool']) {
    const run = guard(`mcp__figma__${tool}`);
    assert.equal(run.status, 2, tool);
    assert.match(run.stderr, /only reads Figma/);
  }
});
