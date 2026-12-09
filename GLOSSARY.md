# Glossary

Domain terms used across the code and the site. Each one has a single module that owns it; change the
definition there, not in a caller.

## Trains and stages

- **Trainset**: one train, e.g. TS023 of the 4RS-DM contract. Only trainsets on the tracked contracts (4RS-DM, 5RS-DM) are recorded one by one.
- **Older fleet**: the 57 trains from the 2RS-DM and 3RS-DM contracts on Purple and Green. They are all in service but not tracked one by one, so they appear only as a count. Owned by `fleet-snapshot.ts` (`untrackedFleet`).
- **Stage**: where a trainset is on a given date: dispatch (in transit), testing, or service. Worked out from its milestones by `lifecycle.ts` (`getCurrentStage`).
- **Shipped**: left the factory or reached the depot. Owned by `contract-progress.ts` (`isShipped`).
- **Delivered**: reached the depot (a depot arrival on or before the date). A train on the road is shipped but not delivered. Owned by `contract-progress.ts` (`isDelivered`).
- **In transit**: shipped, not yet delivered.
- **Pending delivery**: ordered and not yet shipped.
- **Fleet snapshot**: the count of trains in each stage on a date, in total and per line, plus pending. It's what the home page's "Fleet today" panel, `/api/fleet.json` and the Fleet header show. Owned by `fleet-snapshot.ts`.

## Contracts

- **Base order**: the trainsets in a contract's original order; from cars ÷ cars per train when only cars were ordered.
- **Top-up**: a later variation adding trainsets, usually naming the line they're for.
- **Ordered**: base order plus top-ups.
- **Builder**: the maker building most of a base order. This isn't always the awardee: CRRC won 4RS-DM, but Titagarh builds most of it.
- **Delivery terms**: a contract's own deadline (4RS-DM: 173 weeks from award) or schedule window (5RS-DM: Jun 2025 to May 2027). They're read from contract prose and apply only while that text still matches.
- **Recent gap / projected finish**: the median of the last eight non-zero gaps between deliveries, and the base order's completion date if that pace holds.
- **Contract progress**: all of the above for one tracked contract on a date. Owned by `contract-progress.ts`.

## Opening targets

- **Opening target**: a date reported for a line, or one section of it, to open to passengers. Reviewed mappings live in `reviewed-targets.ts` and apply only while the stored text matches.
- **Section**: a stretch of a line that opens on its own, e.g. Pink Line elevated and underground.
- **Outcome**: what happened to a target:
  - missed
  - met
  - held (a "not before" floor that the opening kept to)
  - not taken (an option for a partial opening that didn't happen)
  - pushed back (replaced before it was due)
  - current (the live target)

  Worded by `outcomeText` (full sentences on the timeline) and `outcomeNote` (short notes beside dates).
- **Months late**: months from a section's earliest target to its opening.
- **Delay story**: a line's targets, sections, outcomes and spans on a date. Owned by `delay-story.ts`; look one up with `lineDelayStory(lineId, date)`.

## Lifecycle chart

- **Bar**: one stage interval of one trainset on the Gantt chart.
- **Preview / pinned**: the bar whose details are showing because it's hovered or focused, or because it was clicked. A pinned bar stays until it's clicked again or dismissed. Rules are in `gantt-inspection.ts`; geometry is in `gantt.ts`.
