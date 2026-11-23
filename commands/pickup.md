---
description: Resume work from .claude/handoff.md written by /handoff
---
Read `.claude/handoff.md` in the current project. If it doesn't exist, say so and stop.

Then:
1. Quickly check the handoff against reality: open the key files it lists and run `git status`/`git log -5` if this is a repo. Note anything that has changed since the handoff was written.
2. Give the user a short summary (5 lines max): the goal, the current state, and the first next step.
3. List any open questions from the handoff that need an answer before continuing.
4. If nothing is blocking, start on the first next step. Treat the "Dead ends" section as off-limits unless the user says otherwise.

$ARGUMENTS
