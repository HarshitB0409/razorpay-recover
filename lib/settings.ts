export interface Settings {
  minFirstPayment: number;
  /** No messages from quietStart up to quietEnd (24-hour clock). Equal means no quiet hours. */
  quietStart: number;
  quietEnd: number;
  /** Parent ids. */
  doNotContact: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  minFirstPayment: 5000,
  quietStart: 21,
  quietEnd: 9,
  doNotContact: [],
};

type QuietHours = Pick<Settings, "quietStart" | "quietEnd">;

export function isQuiet(hour: number, { quietStart, quietEnd }: QuietHours): boolean {
  return quietStart <= quietEnd
    ? hour >= quietStart && hour < quietEnd
    : hour >= quietStart || hour < quietEnd;
}

/** The closest hour outside quiet hours; the earlier one if two are equally close. */
export function nearestAllowedHour(hour: number, quiet: QuietHours): number {
  for (let distance = 0; distance < 24; distance++) {
    for (const candidate of [hour - distance, hour + distance]) {
      if (candidate >= 0 && candidate < 24 && !isQuiet(candidate, quiet)) return candidate;
    }
  }
  return hour;
}
