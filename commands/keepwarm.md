---
description: Keep the prompt cache warm while idle (pings every 30 min, stops itself after a few hours without a real message)
argument-hint: "[hours | stop]"
---
Manage a prompt-cache keepalive for this session. Load CronCreate, CronList and CronDelete with ToolSearch first if they aren't loaded.

Arguments: `$ARGUMENTS`

If the argument is `stop`: call CronList, CronDelete every job whose prompt starts with `[keepalive]`, say how many you removed, and stop.

Otherwise:
1. Call CronList. If a job whose prompt starts with `[keepalive]` already exists, say it's already running, give its next run time, and stop.
2. Let H be the argument as a number of hours if one was given, else 4. Let N = H × 2.
3. Call CronCreate with cron `13,43 * * * *`, recurring true, and this prompt with H and N filled in:

   > [keepalive] Prompt-cache keepalive, not a message from the user. Count the [keepalive] messages since the user's last real message, including this one. If the count is below N, reply with only "ok" and call no tools. Otherwise load CronList and CronDelete with ToolSearch if needed, CronDelete the job whose prompt starts with [keepalive], and reply only "keepalive stopped after H h idle".

4. Tell the user in one or two lines: it's running, the next run time from the tool result, and that it stops after H hours without a real message (or with `/keepwarm stop`).
