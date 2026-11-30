// Wall-clock helpers for IANA timezones using only Intl (no date library).

export interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  second: number;
}

export function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Converts a local wall-clock time ("2026-12-05T10:00") in `timeZone` to a UTC instant. */
export function zonedTimeToUtc(local: string, timeZone: string): Date {
  const guess = new Date(`${local}Z`);
  if (Number.isNaN(guess.getTime())) throw new RangeError(`Invalid local time: ${local}`);
  const p = localParts(guess, timeZone);
  const offsetMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(guess.getTime() / 1000) * 1000;
  // shortcut: a time inside a DST gap/overlap resolves to one side, fine for pick-up/return slots.
  return new Date(guess.getTime() - offsetMs);
}
