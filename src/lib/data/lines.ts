import rawLines from '../../../lines.json';
import type { LinesDataset } from './line-types';

// Reviewed conflicts already documented in the Yellow Line evidence notes: shown as "reported dates differ".
const disputed: Record<string, string[]> = { yellow: ['isa-certification', 'cmrs-authorisation'] };

export const lines: LinesDataset['lines'] = Object.fromEntries(
  Object.entries((rawLines as LinesDataset).lines).map(([id, line]) => [id, {
    ...line,
    milestones: line.milestones.map((m) => (disputed[id]?.includes(m.id) ? { ...m, presentation: { disputed: true } } : m))
  }])
);
