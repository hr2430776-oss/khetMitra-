export type BillingUnitKey =
  | 'acres'
  | 'hours'
  | 'trips'
  | 'bigha'
  | 'katha'
  | 'quintals'
  | 'tonnes'
  | 'kg';

export interface BillingUnitOption {
  value: BillingUnitKey;
  labelEn: string;
  labelHi: string;
  shortEn: string;
  shortHi: string;
  group: 'land' | 'time' | 'trolley';
}

export const BILLING_UNITS: BillingUnitOption[] = [
  {
    value: 'acres',
    labelEn: 'Acres (Land)',
    labelHi: 'एकड़ (ज़मीन)',
    shortEn: 'acres',
    shortHi: 'एकड़',
    group: 'land',
  },
  {
    value: 'bigha',
    labelEn: 'Bigha (Land)',
    labelHi: 'बीघा (ज़मीन)',
    shortEn: 'bigha',
    shortHi: 'बीघा',
    group: 'land',
  },
  {
    value: 'katha',
    labelEn: 'Katha (Land)',
    labelHi: 'कट्ठा (ज़मीन)',
    shortEn: 'katha',
    shortHi: 'कट्ठा',
    group: 'land',
  },
  {
    value: 'hours',
    labelEn: 'Hours (Time)',
    labelHi: 'घंटे (समय)',
    shortEn: 'hours',
    shortHi: 'घंटे',
    group: 'time',
  },
  {
    value: 'trips',
    labelEn: 'Trips (Trolley)',
    labelHi: 'चक्कर / ट्रिप (ट्रॉली)',
    shortEn: 'trips',
    shortHi: 'चक्कर (ट्रिप)',
    group: 'trolley',
  },
  {
    value: 'quintals',
    labelEn: 'Quintal (Trolley Weight)',
    labelHi: 'क्विंटल (ट्रॉली वजन)',
    shortEn: 'quintals',
    shortHi: 'क्विंटल',
    group: 'trolley',
  },
  {
    value: 'tonnes',
    labelEn: 'Tonnes / MT (Trolley Weight)',
    labelHi: 'टन (ट्रॉली वजन)',
    shortEn: 'tonnes',
    shortHi: 'टन',
    group: 'trolley',
  },
  {
    value: 'kg',
    labelEn: 'Kg (Trolley Weight)',
    labelHi: 'किलोग्राम (ट्रॉली वजन)',
    shortEn: 'kg',
    shortHi: 'किलो',
    group: 'trolley',
  },
];

export function getBillingUnitOption(unit: string): BillingUnitOption | undefined {
  const normalized = (unit || '').trim().toLowerCase();
  return BILLING_UNITS.find((u) => u.value === normalized);
}

export function getBillingUnitShortLabel(unit: string, language: 'en' | 'hi'): string {
  const found = getBillingUnitOption(unit);
  if (found) {
    return language === 'hi' ? found.shortHi : found.shortEn;
  }
  return unit || (language === 'hi' ? 'इकाई' : 'units');
}

export function getBillingUnitHindi(unit: string): string {
  const found = getBillingUnitOption(unit);
  return found ? found.shortHi : unit;
}
