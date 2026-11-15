---
name: API codegen and Zod compatibility
description: OpenAPI integer schemas can generate zod.int(), which is incompatible with this workspace's installed Zod 3 validator.
---

Use `type: number` for API identifiers when the generated Zod validator must remain compatible with the workspace's Zod 3 runtime.

**Why:** Orval generated `zod.int()` for OpenAPI integer fields, but the installed Zod package exposes the older API and library typechecking failed.

**How to apply:** Before adding integer fields to the OpenAPI spec, check the generated validator/runtime version; prefer the existing numeric identifier convention unless the validator is upgraded deliberately.