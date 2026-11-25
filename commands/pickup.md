---
description: Resume work from the handoff written by /handoff or by the last compaction
---
Look for `.claude/handoff.md` (written by `/handoff`) and `.claude/handoff-auto.md` (written automatically at each compaction) in the current project. If neither exists, say so and stop. If both exist, use the one modified most recently and mention that the other one exists and which is older.

Then:
1. Quickly check the handoff against reality: open the key files it lists and run `git status`/`git log -5` if this is a repo. Note anything that has changed since the handoff was written.
2. Give the user a short summary (5 lines max): which handoff you used, the goal, the current state, and the first next step.
3. List any open questions from the handoff that need an answer before continuing.
4. If nothing is blocking, start on the first next step. Treat the "Dead ends" section as off-limits unless the user says otherwise.

$ARGUMENTS
