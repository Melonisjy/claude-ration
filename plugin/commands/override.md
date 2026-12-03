---
description: Temporarily lift claude-ration limits (e.g. /ration:override 30, /ration:override off)
argument-hint: [minutes|off]
allowed-tools: Bash(node *)
---
Output of the command below. Show it to the user as-is, then stop. Do not run anything yourself.
!`node "${CLAUDE_PLUGIN_ROOT}/node_modules/claude-ration/dist/cli.js" override $ARGUMENTS`
