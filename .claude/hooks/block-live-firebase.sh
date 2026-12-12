#!/bin/bash
# Denies any Firebase command that changes a real project from an agent session.
# Allowed: emulator commands and any command scoped to a demo-* project.
# Production deploys are run by the owner by hand (see CLAUDE.md, "Deploying the backend").
CMD=$(jq -er '.tool_input.command // ""' 2>/dev/null) || exit 0
echo "$CMD" | grep -Eq '(^|[[:space:];&|/])firebase([[:space:]]|$)' || exit 0
echo "$CMD" | grep -Eq 'firebase[^;&|]*(deploy|functions:delete|firestore:delete|database:remove|hosting:disable|use[[:space:]])' || exit 0
if echo "$CMD" | grep -Eq -- '--project[= ]demo-[a-z0-9-]+' && ! echo "$CMD" | grep -Eq 'autodeck-(studio|prod|staging|dev)'; then
  exit 0
fi
jq -n '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:"Changing a real Firebase project is blocked here. Use the emulator (--project demo-autodeck-qa). Live deploys are run by the owner by hand."}}'
