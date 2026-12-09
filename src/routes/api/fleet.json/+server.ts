import { json } from '@sveltejs/kit';
import { todayIsoDate } from '$lib/data/date';
import { fleetSnapshot, untrackedFleet } from '$lib/data/fleet-snapshot';

// A static file built at deploy time, so other sites (e.g. a portfolio's build) can read the same
// numbers as the home page's "Fleet today" panel. It updates whenever the tracker redeploys.
export const prerender = true;

export function GET() {
  const fleet = fleetSnapshot(todayIsoDate());
  return json({
    asOf: fleet.date,
    // Includes the older Purple/Green trains that aren't tracked individually, as the home page does.
    inService: fleet.inService,
    testing: fleet.testing,
    inTransit: fleet.inTransit,
    pending: fleet.pending,
    // Individually tracked trains only (the older fleet isn't split by line).
    lines: fleet.lines
      .map(({ line, inService, testing, inTransit }) => ({ line, inService, testing, inTransit }))
      .filter((l) => l.inService + l.testing + l.inTransit > 0),
    olderInService: untrackedFleet.trainsets
  });
}
