---
name: release-check
description: Run the full pre-release check for AutoDeck and report pass or fail for each step. Use before asking the owner to release main.
---
Run these in order and report pass or fail for each:
1. pnpm verify
2. pnpm test:emulator
3. Start the local stack (see README), open the customer app at 360px width and complete a booking end to end on the emulator.
Then stop. Do not deploy. Live deploys are run by the owner by hand.
