---
status: draft # draft | approved | implemented | superseded
phase: harness # harness | product
packages: [] # e.g. [root, harness]
---

# <spec-slug>: <one-line title>

## Problem

What is wrong or missing, and for whom. Two or three sentences.

## Scope

**In:**

- …

**Out:** (each item says where it goes instead)

- … → <other spec or layer>

## Behaviour

What the system does, from the outside. Inputs, outputs, errors.

## Acceptance criteria

Number them `AC-1`, `AC-2`, … and never renumber. Each is Given / When / Then with an observable value, and names its test file. Cover failure paths.

- **AC-1:** Given …, when …, then … — `path/to/file.test.ts`
- **AC-2 (live procedure):** Given …, when a human runs `<exact command>`, then the output shows `<expected>`. — results recorded below after merge.

## Open questions

Each has a default answer that applies if nobody answers.

- … → default: …

## Decisions

Product-owner decisions, dated.

- YYYY-MM-DD: …

## Dependencies

Specs or layers this needs first.

## Live procedure results

Filled in after merge for any live-procedure criterion: date, command, result, link.
