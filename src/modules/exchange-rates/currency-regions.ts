// Which currency a visitor probably uses. Countries we rent in come from the database;
// these cover where visitors may be besides those.

// Only places whose currency the rate source covers.
const CURRENCY_BY_REGION: Record<string, string> = {
  AU: "AUD",
  BR: "BRL",
  CA: "CAD",
  CH: "CHF",
  CN: "CNY",
  CZ: "CZK",
  DK: "DKK",
  GB: "GBP",
  HK: "HKD",
  HU: "HUF",
  ID: "IDR",
  IL: "ILS",
  IN: "INR",
  IS: "ISK",
  JP: "JPY",
  KR: "KRW",
  MX: "MXN",
  MY: "MYR",
  NO: "NOK",
  NZ: "NZD",
  PH: "PHP",
  PL: "PLN",
  RO: "RON",
  SE: "SEK",
  SG: "SGD",
  TH: "THB",
  TR: "TRY",
  US: "USD",
  ZA: "ZAR",
  AT: "EUR",
  BE: "EUR",
  DE: "EUR",
  ES: "EUR",
  FI: "EUR",
  FR: "EUR",
  GR: "EUR",
  IE: "EUR",
  IT: "EUR",
  NL: "EUR",
  PT: "EUR",
};

// The time zone says where the device is; the language is only a preference.
const REGION_BY_TIME_ZONE: Record<string, string> = {
  "Asia/Bangkok": "TH",
  "Asia/Tokyo": "JP",
  "Asia/Singapore": "SG",
  "Asia/Hong_Kong": "HK",
  "Asia/Shanghai": "CN",
  "Asia/Seoul": "KR",
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Jakarta": "ID",
  "Asia/Manila": "PH",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Perth": "AU",
  "Australia/Adelaide": "AU",
  "Pacific/Auckland": "NZ",
  "Europe/London": "GB",
  "Europe/Paris": "FR",
  "Europe/Berlin": "DE",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Amsterdam": "NL",
  "Europe/Zurich": "CH",
  "Europe/Stockholm": "SE",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
};

export interface CurrencyRegions {
  /** ISO country code to ISO currency code. */
  currencyByRegion: Record<string, string>;
  /** IANA time zone to ISO country code. */
  regionByTimeZone: Record<string, string>;
}

/** The built-in tables, with the Countries table taking priority. */
export function currencyRegions(
  countries: { code: string; currencyCode: string; defaultTimezone: string }[],
): CurrencyRegions {
  const currencyByRegion = { ...CURRENCY_BY_REGION };
  const regionByTimeZone = { ...REGION_BY_TIME_ZONE };
  for (const c of countries) {
    currencyByRegion[c.code] = c.currencyCode;
    regionByTimeZone[c.defaultTimezone] = c.code;
  }
  return { currencyByRegion, regionByTimeZone };
}
