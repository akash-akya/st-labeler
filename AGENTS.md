# AGENTS.md

Build this as a pragmatic TypeScript project with Bun, React, and a functional
style.

## Stack

- Use modern, simple defaults: Bun, TypeScript, React, Vite, and standard Web
  APIs.
- Prefer Bun-native and Web-standard primitives before adding framework
  weight.
- Add libraries only when they clearly reduce complexity.

## Project Shape

- Keep the repo root minimal. Root-level environment and guidance files belong
  there; the Bun workspace lives in `review-tool/`.
- Keep product-facing docs with the Bun workspace.
- Organize executable apps under `apps/`, shared domain code under
  `packages/`, and checked-in taxonomy/config data under `config/`.

## Product Intent

- Build this as a minimal, local-first classification review tool for
  developers working through one manifest at a time.
- Optimize for high-throughput human review: keyboard-driven flows, clear
  status and label decisions, and fast movement from case to case.
- Preserve manifest integrity during review. Prefer changes that keep review
  actions auditable and avoid surprising data loss.

## Engineering Approach

- Prioritize simplicity, readability, and the smallest coherent change.
- Follow `functional core, imperative shell`. Keep review and domain logic in
  pure functions, and keep HTTP handlers, CLI startup, file I/O, object
  storage, and browser effects thin.
- Prefer plain modules, explicit data shapes, immutable updates, and narrow
  APIs over classes, deep abstraction, framework-shaped indirection, or
  speculative configuration.
- Reuse shared review-shell behavior across tasks and keep task-specific logic
  in focused modules.
- Use strict, readable TypeScript for domain data and boundary contracts.
  Prefer simple object types and discriminated unions. Validate external data
  at boundaries.
- Add docs, public types, and comments only when they clarify non-obvious
  decisions.

## React

- Keep components focused on rendering and interaction.
- Move data shaping, validation, and review rules into pure helpers/modules.
- Do not add global state libraries unless local state is clearly not enough.

## UI work style

- For substantial UI changes, make one coherent pass instead of fixing issues
  one by one.
- Check layout, typography, spacing, and control states together before closing
  the task.
- Prefer keyboard-driven, high-legibility interfaces and avoid per-keystroke
  global re-render paths in review flows.

## Testing

- Add targeted tests when changing review rules, manifest mutation, stale-write
  protection, or other behavior that can corrupt review outcomes.
- Prefer domain tests over shell/framework tests when possible.
- Run formatting and targeted tests for changed code.
- Do not run the full test suite unless explicitly asked.

## Agent Behavior

- Be concise.
- Question hidden assumptions and challenge over-engineered, unclear, or risky
  designs.
