---
name: Multer single-file part limit
description: Explains the multipart part-count limit required for valid one-file PDF uploads.
---

For a Multer `single()` upload, do not set Busboy's multipart `parts` limit to exactly 1. Keep the file count at 1, but allow at least 2 parts while separately bounding fields.

**Why:** With Multer 2.3.0 and Busboy 1.6.0, a valid one-file `curl -F` upload produced `LIMIT_PART_COUNT: Too many parts` when `parts` was 1.

**How to apply:** When tightening multipart limits for any single-file endpoint in this workspace, preserve the one-file limit but use a small part limit of at least 2 and test a real multipart upload.