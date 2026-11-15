---
name: Async select initialization
description: Radix hidden form selects may clear asynchronously initialized selections.
---

Only accept values that are actual options when updating controlled Radix selects from form change callbacks.

**Why:** During asynchronous duplicate initialization, the hidden native select emitted an empty change after IGST had been assigned. This silently cleared the tax selection and removed tax from the displayed total. A browser recheck confirmed rejecting non-option values preserves IGST through save and reload.

**How to apply:** When populating selects from fetched drafts or records, do not blindly cast callback strings to enums. Validate membership, especially where an empty selection is not a valid business value.
