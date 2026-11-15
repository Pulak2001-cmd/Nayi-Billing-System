---
name: Checkpoint recovery verification
description: Verify source restoration separately from dependency and running-process recovery.
---

After a rollback reports failure, inspect the current files and history before attempting another restore. Restored files do not prove that the running API has been rebuilt.

**Why:** A rollback restored the complete app, but the managed API process still ran the earlier compiled version and returned 404 for the restored login route. Repeating the rollback was unnecessary; reconciling dependencies and restarting the managed API resolved that mismatch.

**How to apply:** Verify feature files and route registration, install the restored lockfile's dependencies, rebuild shared types, and restart affected managed workflows. Confirm health and protected-route responses. For code-only recovery, do not invoke setup scripts that run database migrations without separate authorization.
