import { z } from 'zod';

/** ISO-8601 UTC timestamp with milliseconds, e.g. 2026-12-15T10:00:00.000Z. */
export const NOW_ISO = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

const StringArray = z.array(z.string());

export function parseStringArray(json: string): string[] {
  return StringArray.parse(JSON.parse(json));
}
