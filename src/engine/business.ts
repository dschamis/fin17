import { toHP12 } from './decimal';
import type { BusState } from './types';

// ======================== %CHG ========================
// %CHANGE = ((NEW - OLD) / OLD) * 100

export function calcBusPctChg(bus: BusState): number {
  if (bus.oldVal === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(((bus.newVal - bus.oldVal) / bus.oldVal) * 100);
}

export function calcBusNew(bus: BusState): number {
  return toHP12(bus.oldVal * (1 + bus.pctChg / 100));
}

export function calcBusOld(bus: BusState): number {
  const denom = 1 + bus.pctChg / 100;
  if (denom === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(bus.newVal / denom);
}

// ======================== %TOTL ========================
// %TOTAL = (PART / TOTAL) * 100

export function calcBusPctTotl(bus: BusState): number {
  if (bus.total === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12((bus.part / bus.total) * 100);
}

export function calcBusPart(bus: BusState): number {
  return toHP12((bus.total * bus.pctTotl) / 100);
}

export function calcBusTotal(bus: BusState): number {
  if (bus.pctTotl === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12((bus.part / bus.pctTotl) * 100);
}

// ======================== MU%C ========================
// MARKUP%C = ((PRICE - COST) / COST) * 100

export function calcBusMuC(bus: BusState): number {
  if (bus.cost === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(((bus.price - bus.cost) / bus.cost) * 100);
}

export function calcBusPriceFromMuC(bus: BusState): number {
  return toHP12(bus.cost * (1 + bus.muC / 100));
}

export function calcBusCostFromMuC(bus: BusState): number {
  const denom = 1 + bus.muC / 100;
  if (denom === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(bus.price / denom);
}

// ======================== MU%P ========================
// MARKUP%P = ((PRICE - COST) / PRICE) * 100

export function calcBusMuP(bus: BusState): number {
  if (bus.price === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(((bus.price - bus.cost) / bus.price) * 100);
}

export function calcBusPriceFromMuP(bus: BusState): number {
  const denom = 1 - bus.muP / 100;
  if (denom === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(bus.cost / denom);
}

export function calcBusCostFromMuP(bus: BusState): number {
  return toHP12(bus.price * (1 - bus.muP / 100));
}
