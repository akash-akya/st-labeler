# Splits Review UI Plan

Status: implemented and shipped; retained as a historical design and implementation record.

Current implementation lives primarily in:

- `apps/review-tool/web/src/SplitsReviewApp.tsx`
- `apps/review-tool/web/src/splits/*`
- `packages/task-splits/src/*`

## Goal

Build a local-first splits review task in the existing review tool that feels close to the current classification reviewer while supporting split-specific editing.

The reviewer must let a user:

- verify split boundaries across a PDF
- easily drag a page or contiguous page range in and out of a split group
- optionally assign or clear split types
- approve a case even when some splits remain untyped
- save work with the same pragmatic, manifest-backed flow as classification

## Confirmed assumptions

- Stay close to the classification shell and save flow.
- Use a single case-level reviewer note.
- Split types use a dedicated checked-in allowlist at `config/split-labels.json`.
- No extra evidence sources in v1 beyond the PDF, manifest, and the per-case input payloads already present.
- Support one-click approval of an unchanged case.
- Keep drag and drop as a primary interaction.

## Allowed split labels

The split reviewer must only allow labels from:

- `config/split-labels.json`

Notes:

- `null` remains valid and means an untyped split.
- the picker must only offer values from the split-label allowlist
- if an existing manifest contains legacy values outside the allowlist, the UI should treat them as non-pickable legacy values until the reviewer changes or clears them

## Manifest context

From `st_evals/splits/manifest.json`:

- each case represents one source PDF
- `expected_result.value` is an ordered array of contiguous page ranges
- each range has:
  - `page_range.first`
  - `page_range.last`
  - optional `final_document_type_id`
- all pages must stay covered in order
- split types are optional and `null` is common
- cases range from small 1-page files to large multi-split documents

Implications for the UI:

- boundary review is the primary job
- types are secondary and optional
- the main review surface should show document structure, not just a form field
- large-page-count cases need fast keyboard and drag workflows

## Terminology

Use **split** in the product UI, with this meaning:

- a split is one contiguous page group
- a split may have a type or be untyped

Avoid using "ungrouped" as the main user-facing term. A split with no type is still a valid split.

## UX principles

1. **Structure first, type second**
   - reviewers should be able to verify or fix boundaries before thinking about labels
2. **Drag first, buttons second**
   - dragging pages in and out of splits should be the fastest path
   - explicit controls remain available for precision and accessibility
3. **Optional types stay non-blocking**
   - untyped splits are allowed and should not block approval
4. **Classification-like shell**
   - keep queue, save/reset, reviewer note, and manifest conflict behavior familiar
5. **Auditable, unsurprising edits**
   - preserve full page coverage, no reordering, no hidden data loss

## Proposed screen layout

```text
| Queue / filters | Split workspace | Inspector / actions |
```

### Top bar

Keep the same overall framing as classification:

- title: `Split Review`
- reviewer identity
- status counts
- dirty/saved indicator
- `Save`
- `Reset all`

This should visually match the existing classification reviewer so task switching feels familiar.

## Left panel: queue

Very similar to classification, but each row summarizes split work.

### Row content

Each case row should show:

- filename
- status badge
- page count
- split count
- untyped split count
- dirty marker
- compact case id copy chip

Example row metadata:

- `25 pages`
- `6 splits`
- `1 untyped`

### Filters

Keep v1 simple and aligned with classification:

- status
- filename
- case id
- type contains

Optional small addition if needed during implementation:

- `has untyped splits`

## Center panel: split workspace

The center panel is the main difference from classification.

### Overall structure

Use a two-part workspace:

1. **split ribbon** at the top
2. **focused PDF viewer** below it

This keeps the document structure and the detailed page view visible together.

### Split ribbon

Render the current case as an ordered series of split cards.

Each split card should show:

- split index
- page range
- type pill or `Untyped`
- page tiles for each page in the split

Each page tile should show:

- page number
- thumbnail preview
- focused state
- selected state

### Visual styling

The workspace should look related to classification but more structural:

- split cards with subtle borders and soft backgrounds
- untyped splits shown in neutral gray, not error red
- focused page with strong outline
- selected contiguous range with soft accent fill
- clear drop targets during drag operations

## Primary interactions

### Focus and selection

- click a page tile to focus that page
- shift-click or shift-arrow to extend to a contiguous range
- clicking a split header can select the whole split
- dragging any selected page drags the full selected range

### Drag pages out of a split

This is a primary workflow.

Example:

- before: `1–10`
- select `4–6`
- drag to a new-split insertion slot
- after: `1–3 | 4–6 | 7–10`

Expected behavior:

- the source split closes around the removed pages
- the dropped range becomes its own split
- the new split starts with a sensible type default

### Drag pages into another split

Example:

- before: `1–3 | 4–6 | 7–10`
- drag `4–6` onto `7–10`
- after: `1–3 | 4–10`

Expected behavior:

- the target split absorbs the moved pages
- the source split shrinks or disappears if fully consumed
- the moved pages adopt the target split type

### Valid drag targets

To preserve manifest integrity, drag and drop must never reorder pages.

Valid drops should be limited to:

- the previous neighboring split
- the next neighboring split
- an insertion slot that creates a new split without changing page order

Invalid distant drops should show clear rejection feedback.

### Explicit editing controls

Even with drag as the main mode, keep explicit controls in the inspector:

- `Split selection`
- `Merge with previous`
- `Merge with next`
- `Set type`
- `Clear type`

These provide precise fallbacks and improve accessibility.

## Focused PDF viewer

The lower part of the center panel should reuse the feel of the current PDF viewer.

Requirements:

- synchronized with the focused page tile
- page navigation
- zoom controls
- keyboard-friendly behavior
- large enough to verify boundary mistakes quickly

The viewer should not take over the task. It supports the ribbon rather than replacing it.

## Right panel: inspector

The inspector should be action-oriented and always answer two questions:

- what is selected?
- what can I do next?

### Section 1: case summary

Show:

- filename
- copyable case id
- page count
- split count
- untyped split count
- diversity tags when available
- case review status

### Section 2: current selection

Show the current page selection:

- `Page 7 selected`
- or `Pages 7–12 selected`

Actions:

- `Split selection`
- `Set type`
- `Clear type`

Helpful instructional text:

- drag onto a neighboring split to merge
- drag into a gap to create a new split

### Section 3: current split

Show the split containing the focused page:

- range
- current type
- searchable type combobox
- `Clear type`
- `Merge with previous`
- `Merge with next`

Optional small controls if needed during implementation:

- absorb previous page
- absorb next page
- release first page
- release last page

These are secondary to drag and drop but can stay available for precision.

### Section 4: review note and approval

Show:

- case-level reviewer note textarea
- compact change summary when dirty
- primary approval action
- previous/next case navigation

Primary button labels:

- unchanged: `Approve as-is`
- dirty: `Approve changes`

## Type behavior

### Type assignment

Types are optional.

- reviewers can set a type only from `config/split-labels.json`
- reviewers can clear a type and keep the split intact
- clearing a type sets `final_document_type_id` to `null`

### Drag defaults

When pages are dragged:

- dragging a range into another split adopts the target split type
- dragging a range into a new split should start by inheriting the source split type
- the reviewer can immediately change or clear the type afterward

This keeps boundary repair fast without forcing additional steps.

## Approval and validation rules

Approval should be close to classification, but with split-specific validation.

### Approval requires

- all pages covered
- no overlaps
- no gaps
- ranges ordered correctly
- each range valid within document page count

### Approval does not require

- every split to have a type

### UI messaging

Untyped splits should appear as an informational warning, not a blocking error.

Examples:

- `3 untyped splits remain`
- `Structure valid`

### One-click approval

Support approving an unchanged case directly.

That approval should still record human review metadata even when the split structure stays unchanged.

## Keyboard UX

Keep shortcut patterns close to classification where possible.

Recommended shortcuts:

- `j` / `k` — next / previous case
- `←` / `→` — move focused page
- `Shift + ←/→` — extend selection
- `s` — split selection
- `t` — set type for current split or selection
- `Backspace` or `0` — clear type
- `a` — approve current case
- `Enter` — save all
- `Cmd/Ctrl + S` — save all

If some shortcuts conflict during implementation, keep the smallest consistent set rather than overloading the UI.

## Non-goals for v1

Do not include these in the first implementation pass:

- exclude workflow
- per-split notes
- token-level OCR interaction
- generated child / split history evidence panes
- remote collaboration or multi-user coordination beyond existing stale-write protection

## Technical plan

The current review infrastructure is classification-shaped. Splits will require a small but real generalization.

### 1. Add a splits task module

Create a new task package, likely `packages/task-splits`, to:

- parse the splits manifest
- validate split cases
- load and enforce the checked-in split taxonomy from `config/split-labels.json`
- build a split review session
- apply split reviews back to the manifest
- expose PDF artifact metadata

### 2. Generalize task review payloads

The current task abstraction and API payload assume a single `label` string.

Splits need a task-specific save payload containing at least:

- updated split ranges
- optional case note
- approval intent

Planned refactor:

- make the task module generic over review input/output types
- let the server validate task-specific request bodies
- keep stale digest protection unchanged

### 3. Add split-specific session contracts

Classification currently exposes `expectedValue: string` and related label-centric fields.

Splits need session data shaped around structure:

- page count
- ordered splits
- split count
- untyped split count
- optional human review metadata
- optional source file name and PDF availability

Use explicit TypeScript object types and discriminated task/session contracts rather than forcing splits into the classification case shape.

### 4. Build split domain helpers

Keep the core logic pure and separate from React.

Helpers should cover:

- normalize and validate split arrays
- preserve adjacent same-type splits without auto-merging them
- detect legacy out-of-allowlist type values cleanly
- derive split counts and untyped counts
- selection to drag payload conversion
- drag target validation
- move range into adjacent split
- extract range into new split
- merge adjacent splits
- set and clear split types
- compare current splits to original splits for change summaries
- compute approval validity

### 5. Add split reviewer components

Likely new web components/modules:

- queue row metadata for splits
- split ribbon/workspace
- split card
- page tile
- drop target slot
- split inspector
- task-aware app shell routing or rendering

The classification UI should remain intact and the splits UI should be introduced as a parallel task view.

### 6. Reuse the existing PDF viewer where practical

Reuse existing PDF loading and rendering patterns, but add synchronization between:

- focused page in the split ribbon
- selected page in the viewer

Prefer incremental reuse over introducing a second PDF stack.

### 7. Persist review metadata in the manifest

When saving a split review:

- write updated `expected_result.value`
- store case-level human review metadata in `meta.human_review`
- set case status to the human-reviewed state used by the tool

Use the same approved-vs-changed distinction as classification:

- `approved` when splits are unchanged
- `changed` when ranges or types differ

The exact `human_review` shape can be generalized to support task-specific payloads, but it must keep reviewer, reviewed-at, action, and note.

### 8. Keep save semantics close to classification

Preserve:

- draft editing in the browser
- explicit save
- reset current/all drafts
- manifest digest conflict protection
- per-case save updates folded into one session

## Proposed implementation sequence

### Phase 1: data and contracts

- add split manifest types
- add `config/split-labels.json` as the authoritative split taxonomy
- add split task package
- refactor core task/module API to support task-specific review payloads
- update server API typing and validation

### Phase 2: split session state and pure helpers

- add split draft model
- add split validation helpers
- add drag/drop transformation helpers
- add change summary helpers

### Phase 3: UI shell and queue

- add task-aware top-level app rendering
- add split queue rows and filters
- add case summary and dirty state wiring

### Phase 4: split workspace

- implement split ribbon
- implement page tiles and selection model
- sync focused page with PDF viewer

### Phase 5: drag and drop

- drag single page or contiguous page range
- valid adjacent split drop targets
- insertion slots for creating new splits
- clear invalid-drop feedback

### Phase 6: inspector and approval flow

- selection actions
- type combobox
- clear/set type actions
- case note
- approve as-is / approve changes

### Phase 7: tests

Add targeted tests for the risky behaviors:

- split normalization
- no-gap/no-overlap validation
- drag extraction into new split
- drag absorption into neighboring split
- merge behavior
- clear type behavior
- unchanged approval vs changed approval
- manifest mutation and stale-write protection

## Acceptance criteria

The plan is complete when the implemented splits reviewer can do all of the following:

- open a splits manifest through the existing review server
- show a queue of split cases with useful metadata
- render a split ribbon with page thumbnails
- let the reviewer select a page or contiguous page range
- let the reviewer drag a page or range in and out of a split easily
- let the reviewer create a new split by dropping into an insertion slot
- let the reviewer set or clear split types
- allow approval even when some splits are untyped
- save manifest changes with reviewer metadata and stale-write protection
- keep the classification reviewer working unchanged

## Recommendation

Implement the splits reviewer as a new task-specific UI on top of a slightly more general task contract layer, not as a one-off fork of the classification screen and not as a direct port of `bundled-document-splits-reviewer.html`.

That gives us:

- familiar workflow from classification
- the drag-and-drop power of the older prototype
- a split-native mental model
- a smaller long-term maintenance cost
