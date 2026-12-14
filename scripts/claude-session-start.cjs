'use strict';
// Claude Code SessionStart hook: injects the upshot-start skill as session context.
const fs = require('node:fs');
const path = require('node:path');

const PREAMBLE =
  'Upshot is active in this session (harness: Claude Code). Before acting on development work, use the Skill tool to invoke the relevant `upshot:` skill, starting with `upshot:upshot-start`. Its full text follows.';

function stripFrontmatter(text) {
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  return match ? text.slice(match[0].length) : text;
}

function buildSessionContext(pluginRoot) {
  try {
    const file = path.join(pluginRoot, 'skills', 'upshot-start', 'SKILL.md');
    const body = stripFrontmatter(fs.readFileSync(file, 'utf8')).trim();
    return `${PREAMBLE}\n\n${body}`;
  } catch {
    return null;
  }
}

if (require.main === module) {
  const context = buildSessionContext(path.join(__dirname, '..'));
  if (context !== null) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context },
      }),
    );
  }
}

module.exports = { buildSessionContext };
