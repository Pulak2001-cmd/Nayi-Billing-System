---
name: Large PDF batch buffering
description: Resource-safety rule for high-count PDF import endpoints.
---

High-count PDF batches must use temporary disk-backed uploads, strict aggregate-size and concurrent-batch admission limits, and guaranteed cleanup. Do not switch these endpoints to in-memory multipart storage.

**Why:** Per-file limits are not enough. A 50-file batch at 10 MB per file can retain roughly 500 MB before extraction begins, with base64 conversion increasing peak memory further.

**How to apply:** For any large batch-upload flow, bound file count, per-file bytes, aggregate bytes, admitted requests, and downstream work separately. Load only the files covered by active downstream worker permits, and delete temporary files in a `finally` path.