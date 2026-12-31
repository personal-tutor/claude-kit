// The bash that a session uses. On Windows, "bash" on PATH can be the one of WSL.
import { execFileSync } from 'node:child_process';

import { sessionEnv } from './session.mjs';

const gitExecPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();

export const bash = sessionEnv({}, gitExecPath).CLAUDE_CODE_GIT_BASH_PATH ?? 'bash';
