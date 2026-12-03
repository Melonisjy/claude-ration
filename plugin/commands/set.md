---
description: Set a claude-ration limit (e.g. /ration:set daily.stop 75)
argument-hint: <daily.stop|daily.warn|weekly.stop|weekly.warn|graceful> <value>
allowed-tools: Bash(node *)
---
Output of the command below. Show it to the user as-is, then stop. Do not run anything yourself.
!`node "${CLAUDE_PLUGIN_ROOT}/node_modules/claude-ration/dist/cli.js" config set $ARGUMENTS`
