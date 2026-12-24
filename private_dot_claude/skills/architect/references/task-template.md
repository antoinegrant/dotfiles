# NN: Short title

**Depends on:** ids, or none
**Can run in parallel with:** ids, or none
**Size:** one session, about N hours

## Goal
One or two sentences: what exists when this is done, and who can see or run it.

## Source of truth
Quote the rule(s) from PRODUCT.md this task implements, and link the ARCHITECTURE.md section.

## Scope
- Do: ...
- Files you may touch: ...
- Out of scope (belongs to another task): ...

## Design (UI tasks only)
DESIGN.md screens and `design/` frames this task builds; the states it covers; widths. Visual checks and approval: see the ui-designer skill's `references/verify.md`.

## Interface
What this task takes in from earlier tasks and what it hands to later ones (function signatures, file formats, endpoints).

## Acceptance checks
Written first, and they must fail before the code. Expected values come from PRODUCT.md, not from running the code.
- [ ] Given ..., when ..., then ... (value from the rule)
- [ ] ...
- [ ] Project test/lint/build commands pass.

## Notes
Risks, links, sample data to use (path), decisions the implementer must not change without asking.
