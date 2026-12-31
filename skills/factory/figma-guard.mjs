// PreToolUse hook of a ticket session: the Figma server can also change designs,
// and a ticket only reads them. A tool that is not listed here is blocked.
import { readFileSync } from 'node:fs';

const READS = [
  'download_assets',
  'get_code_connect_map',
  'get_design_context',
  'get_libraries',
  'get_metadata',
  'get_motion_context',
  'get_screenshot',
  'get_variable_defs',
  'search_design_system',
  'whoami',
];

const { tool_name: tool } = JSON.parse(readFileSync(0, 'utf8'));
if (!READS.includes(tool.replace('mcp__figma__', ''))) {
  console.error(`The factory only reads Figma. ${tool} is not allowed.`);
  process.exitCode = 2;
}
