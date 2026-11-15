---
name: Company asset responses
description: Reliable serving behavior for uploaded company logos and signatures.
---

Serve the small, size-limited company logo and signature files by downloading them to a buffer before ending the HTTP response.

**Why:** Directly piping the GCS file read stream produced a 200 response that transferred no bytes, stayed open for five minutes, and was then aborted by the proxy. The same stored object downloaded successfully through the GCS client.

**How to apply:** For these company assets, keep the upload size limit and send the downloaded buffer with explicit content type and length headers. Do not switch this endpoint back to direct GCS streaming without verifying response completion through the Replit proxy.