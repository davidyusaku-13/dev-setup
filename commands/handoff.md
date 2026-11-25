---
description: Write a handoff doc so a fresh session can continue this work
---
Write `.claude/handoff.md` in the current project (create `.claude/` if needed; overwrite the file if it exists).

The reader is a brand-new Claude session with zero memory of this one. Write current state, not a story of the session. Be concrete and terse: exact paths, commands, error messages, function names. If a section has nothing, write "None".

Sections:

1. **Goal**: the objective and what "done" means
2. **Current state**: what works, what's in progress, uncommitted changes, build/test status (run `git status` if this is a repo)
3. **Decisions**: each decision with its reason
4. **Dead ends**: approaches tried that failed, and why. Be specific so they aren't retried.
5. **Key files**: every file created, modified or deleted this session, with one line on what changed; then any other files the next session must read, with one line on their role. When the folder isn't a git repo, this list is the only record of what changed.
6. **Next steps**: ordered list; the first item is the immediate next action
7. **Open questions**: anything waiting on the user

At the end, if anything learned is durable project knowledge rather than task state (conventions, architecture, commands), list it under "Suggested CLAUDE.md additions". Don't edit CLAUDE.md yourself.

$ARGUMENTS

When done, show the file path and tell the user to start a new session and run `/pickup`.
