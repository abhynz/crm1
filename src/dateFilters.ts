/** YYYY-MM-DD in local timezone (for date inputs / API filters). */
export function localDateString(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

export function yesterdayString(): string {
  return localDateString(addDays(new Date(), -1));
}

export function todayString(): string {
  return localDateString(new Date());
}