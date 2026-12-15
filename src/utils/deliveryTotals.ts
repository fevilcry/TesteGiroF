import type { DeliveryEntry } from '../types/app';

// New entries are prepended. A saved daily total covers the older earnings
// for that date, while later incremental earnings still add to it.
export function getCountedDeliveries(entries: DeliveryEntry[]): DeliveryEntry[] {
  const closedDates = new Set<string>();
  return entries.flatMap((entry) => {
    if (closedDates.has(entry.date)) {
      return entry.dailyExpense > 0 ? [{ ...entry, gross: 0 }] : [];
    }
    if (entry.isDayTotal) closedDates.add(entry.date);
    return [entry];
  });
}
