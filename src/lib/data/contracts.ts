// Contract summaries for the Home "Contracts" card.
// All procurement records come from trainsets.json; legacy orders are not tracked train by train.
import { todayIsoDate } from './date';
import { contractProgress, type ContractProgress } from './contract-progress';
import { contractCode, type TrainDesign } from './presentation';
import { dataset, resolvedTrainsets } from './resolve';
import type { Money } from './types';

export interface ContractSummary {
  id: string;
  code: string;
  tracked: boolean;
  year?: string;
  awardee?: string;
  design?: TrainDesign;
  ordered?: number;
  orderedBasis?: 'trainsets' | 'cars';
  baseTrainsets?: number;
  baseCars?: number;
  carsPerTrain?: number;
  value?: Money;
  dates: { label: string; date?: string }[];
  variations: { date?: string; trainsets?: number; cars?: number; value?: Money; line?: string; comments?: string }[];
  manufacturers: string[];
  lines: string[];
  delivered: number;
  inService: number;
  perLine: ContractProgress['perLine'];
  description?: string;
  orderDescription?: string;
  contractPeriod?: string;
  comments?: string;
  sources?: string[];
}

const details = dataset.contracts;

function trackedSummary(p: ContractProgress): ContractSummary {
  const c = p.contract;
  const trains = resolvedTrainsets.filter((t) => t.contractId === p.id);
  return {
    description: c.description,
    contractPeriod: c.contract_period,
    comments: c.comments,
    sources: c.sources,
    id: p.id,
    code: p.code,
    tracked: true,
    year: c.awarded_on?.slice(0, 4),
    awardee: c.awardee,
    design: p.design,
    ordered: p.ordered,
    orderedBasis: p.basis,
    baseTrainsets: p.baseOrder,
    baseCars: c.base_cars,
    carsPerTrain: dataset.rolling_stock[c.rolling_stock[0]]?.cars_per_trainset,
    value: c.base_contract_value,
    dates: [
      { label: 'Tendered', date: c.tendered_on },
      { label: 'Awarded', date: c.awarded_on },
      { label: 'Signed', date: c.signed_on }
    ].filter((d) => d.date),
    variations: (c.variations ?? []).map((v) => ({ date: v.ordered_on, trainsets: v.additional_trainsets, cars: v.additional_cars, value: v.contract_value, line: v.intended_line })),
    manufacturers: [...new Set(trains.map((t) => t.manufacturer))],
    lines: p.perLine.map((l) => l.line),
    delivered: p.deliveries.length,
    inService: p.inService,
    perLine: p.perLine
  };
}

/** Legacy procurement records do not contribute to tracked fleet totals. */
const legacy: ContractSummary[] = Object.keys(details).filter((id) => details[id].tracked === false).map((id) => ({
  id,
  code: contractCode(id),
  tracked: false,
  year: details[id].year,
  description: details[id].description,
  awardee: details[id].awardee,
  baseTrainsets: details[id].base_trainsets,
  baseCars: details[id].base_cars,
  orderDescription: details[id].order_description,
  value: details[id].base_contract_value,
  contractPeriod: details[id].contract_period,
  comments: details[id].comments,
  sources: [...new Set([...details[id].sources, ...(details[id].variations ?? []).flatMap((v) => v.sources ?? [])])],
  design: 'beml-og',
  dates: details[id].signed_on ? [{ label: 'Signed', date: details[id].signed_on }] : [],
  variations: (details[id].variations ?? []).map((v) => ({ date: v.ordered_on, trainsets: v.additional_trainsets, cars: v.additional_cars, value: v.contract_value, line: v.intended_line, comments: v.comments })),
  manufacturers: details[id].manufacturers ?? [],
  lines: details[id].lines ?? [],
  delivered: 0,
  inService: 0,
  perLine: []
}));

export function contractSummaries(today = todayIsoDate()): ContractSummary[] {
  return [...legacy, ...contractProgress(today).map(trackedSummary)];
}

export function formatMoney(m?: Money): string | undefined {
  if (!m) return undefined;
  const symbol = m.currency === 'INR' ? '\u20b9' : `${m.currency} `;
  return `${symbol}${m.amount.toLocaleString('en-IN')} ${m.unit}`;
}
