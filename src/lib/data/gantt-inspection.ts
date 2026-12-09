// What the Lifecycle Gantt shows details for, as pure state transitions. The component owns the DOM
// side (timers, focus, the popover); these rules decide what is inspected.
//
//   Preview: a bar under the mouse or keyboard focus. Touch never previews: a tap pins instead.
//   Pinned:  a clicked bar; it stays until clicked again, dismissed, or its bar disappears. While a
//            bar is pinned, hovering others doesn't replace it.
//   Dismiss: clears both. The component then returns focus to the bar, and that one focus event must
//            not reopen the preview, hence `suppressFocus`.

export interface BarRef { trainId: string; segmentId: string }

export interface InspectionState<T extends BarRef> {
  pinned: T | null;
  preview: T | null;
  /** Ignore the next focus event (the one caused by returning focus after a dismiss). */
  suppressFocus: boolean;
}

export type InspectionEvent<T extends BarRef> =
  | { type: 'enter'; bar: T; via: 'mouse' | 'touch' | 'pen' | 'focus' }
  | { type: 'click'; bar: T }
  /** The pointer or focus left and the grace period passed; also when the chart's date range changes. */
  | { type: 'leave' }
  /** Escape or the popover's close button; `refocus` when focus will be returned to the bar. */
  | { type: 'dismiss'; refocus: boolean }
  /** The train's details were opened from the popover. */
  | { type: 'open' }
  /** The visible trains changed: drop inspections whose bar (or, for a preview, train) is gone. */
  | { type: 'prune'; bars: BarRef[] };

export const sameBar = (a: BarRef | null, b: BarRef | null) => !!a && !!b && a.trainId === b.trainId && a.segmentId === b.segmentId;

export function initialInspection<T extends BarRef>(): InspectionState<T> {
  return { pinned: null, preview: null, suppressFocus: false };
}

/** The bar whose details are showing: the pinned one wins over a preview. */
export const inspectedBar = <T extends BarRef>(s: InspectionState<T>) => s.pinned ?? s.preview;

export function inspectionReducer<T extends BarRef>(s: InspectionState<T>, e: InspectionEvent<T>): InspectionState<T> {
  switch (e.type) {
    case 'enter':
      if (e.via === 'touch' || e.via === 'pen') return s;
      if (e.via === 'focus' && s.suppressFocus) return { ...s, suppressFocus: false };
      return s.pinned ? s : { ...s, preview: e.bar };
    case 'click':
      return { ...s, pinned: sameBar(s.pinned, e.bar) ? null : e.bar, preview: null };
    case 'leave':
      return s.preview ? { ...s, preview: null } : s;
    case 'dismiss':
      return { pinned: null, preview: null, suppressFocus: e.refocus };
    case 'open':
      return { ...s, pinned: null, preview: null };
    case 'prune': {
      const pinned = s.pinned && e.bars.some((b) => sameBar(b, s.pinned)) ? s.pinned : null;
      const preview = s.preview && e.bars.some((b) => b.trainId === s.preview!.trainId) ? s.preview : null;
      return pinned === s.pinned && preview === s.preview ? s : { ...s, pinned, preview };
    }
  }
}

/** Legend highlight: clicking a stage pins it (clicking it again unpins); hovering previews another. */
export const togglePinned = <T>(current: T | null, next: T): T | null => (current === next ? null : next);
export const emphasizedStage = <T>(pinned: T | null, preview: T | null): T | null => preview ?? pinned;
