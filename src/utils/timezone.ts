export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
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
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/* Converts a local wall-clock time ("2026-12-05T10:00") in `timeZone` to a UTC instant. */
export function zonedTimeToUtc(local: string, timeZone: string): Date {
  const guess = new Date(`${local}Z`);
  if (Number.isNaN(guess.getTime()))
    throw new RangeError(`Invalid local time: ${local}`);
  const p = localParts(guess, timeZone);
  const offsetMs =
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) -
    Math.floor(guess.getTime() / 1000) * 1000;
  return new Date(guess.getTime() - offsetMs);
}
