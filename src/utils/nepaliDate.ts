// Exact Bikram Sambat (BS) <-> Gregorian (AD) converter (2080 BS – 2086 BS verified)
// Anchor: Baisakh 1, 2080 BS === April 14, 2023 AD (checked: Poush 11, 2083 BS === Dec 26, 2026 AD)

export interface BsDate {
  year: number;
  month: number; // 1..12 (1 = Baisakh, 12 = Chaitra)
  day: number; // 1..32
  weekday: number; // 0 = Sun..6 = Sat
  approx?: boolean;
}

export const BS_MONTHS_NE = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
];

export const BS_MONTHS_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

export const AD_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const AD_MONTHS_NE = [
  'जनवरी',
  'फेब्रुअरी',
  'मार्च',
  'अप्रिल',
  'मे',
  'जुन',
  'जुलाई',
  'अगस्ट',
  'सेप्टेम्बर',
  'अक्टोबर',
  'नोभेम्बर',
  'डिसेम्बर',
];

export const WEEKDAYS_NE = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिही', 'शुक्र', 'शनि'];
export const WEEKDAYS_FULL_NE = [
  'आइतबार',
  'सोमबार',
  'मंगलबार',
  'बुधबार',
  'बिहीबार',
  'शुक्रबार',
  'शनिबार',
];
export const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_FULL_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

// Month lengths [Baisakh..Chaitra]
export const BS_YEAR_DAYS: Record<number, number[]> = {
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365 (2023-04-14)
  2081: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 366 (2024-04-13)
  2082: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 365 (2025-04-14)
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 (2026-04-14)
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 365 (2027-04-14)
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 366 (2028-04-13)
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 365 (2029-04-14)
};

export const BS_SUPPORTED_MIN = 2080;
export const BS_SUPPORTED_MAX = 2086;

const ANCHOR_BS_YEAR = 2080;
const ANCHOR_AD_UTC = Date.UTC(2023, 3, 14); // 2023-04-14
const MS_PER_DAY = 86_400_000;

export function toDevanagariDigits(value: string | number): string {
  const map: Record<string, string> = {
    '0': '०',
    '1': '१',
    '2': '२',
    '3': '३',
    '4': '४',
    '5': '५',
    '6': '६',
    '7': '७',
    '8': '८',
    '9': '९',
  };
  return String(value).replace(/[0-9]/g, (d) => map[d] ?? d);
}

export function getBsMonthDays(year: number, month: number): number {
  const arr = BS_YEAR_DAYS[year];
  if (arr && arr[month - 1] !== undefined) return arr[month - 1];
  // Safe fallback for out-of-range years
  return month <= 5 ? 31 : 30;
}

export function adToBs(date: Date): BsDate {
  const targetUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / MS_PER_DAY);
  const weekday = date.getDay();

  if (diffDays >= 0) {
    let year = ANCHOR_BS_YEAR;
    while (year <= BS_SUPPORTED_MAX) {
      const months = BS_YEAR_DAYS[year];
      for (let m = 0; m < 12; m++) {
        if (diffDays < months[m]) {
          return { year, month: m + 1, day: diffDays + 1, weekday };
        }
        diffDays -= months[m];
      }
      year++;
    }
  }

  // Approximate fallback for dates outside 2080..2086 BS
  const adM = date.getMonth();
  const bsYear = adM > 3 || (adM === 3 && date.getDate() >= 14) ? date.getFullYear() + 57 : date.getFullYear() + 56;
  const approxMonth = ((adM + 8) % 12) + 1;
  return { year: bsYear, month: approxMonth, day: Math.min(30, date.getDate()), weekday, approx: true };
}

export function bsToAd(bsYear: number, bsMonth: number, bsDay: number): Date {
  let days = 0;
  if (bsYear >= ANCHOR_BS_YEAR && bsYear <= BS_SUPPORTED_MAX) {
    for (let y = ANCHOR_BS_YEAR; y < bsYear; y++) {
      days += BS_YEAR_DAYS[y].reduce((sum, d) => sum + d, 0);
    }
    const months = BS_YEAR_DAYS[bsYear];
    for (let m = 0; m < bsMonth - 1; m++) {
      days += months[m];
    }
    days += bsDay - 1;
    const utcMs = ANCHOR_AD_UTC + days * MS_PER_DAY;
    const u = new Date(utcMs);
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
  }

  // Approximate fallback
  const adYear = bsMonth >= 9 ? bsYear - 56 : bsYear - 57;
  const adMonth = (bsMonth + 3) % 12;
  return new Date(adYear, adMonth, Math.min(28, bsDay));
}

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

// Fixed annual Nepali festivals/days by BS MM-DD
export const BS_FIXED_EVENTS: Record<string, { ne: string; en: string; holiday?: boolean }> = {
  '01-01': { ne: 'नेपाली नयाँ वर्ष', en: 'Nepali New Year', holiday: true },
  '01-11': { ne: 'लोकतन्त्र दिवस', en: 'Loktantra Diwas' },
  '01-18': { ne: 'अन्तर्राष्ट्रिय मजदुर दिवस (मे १)', en: 'International Labour Day', holiday: true },
  '02-15': { ne: 'गणतन्त्र दिवस', en: 'Republic Day (Nepal)', holiday: true },
  '03-15': { ne: 'असार १५ / दही चिउरा खाने दिन', en: 'National Paddy Day (Dahi Chiura)' },
  '04-01': { ne: 'साउने संक्रान्ति', en: 'Saune Sankranti' },
  '06-03': { ne: 'संविधान दिवस', en: 'Constitution Day (Nepal)', holiday: true },
  '10-01': { ne: 'माघे संक्रान्ति', en: 'Maghe Sankranti', holiday: true },
  '10-16': { ne: 'शहीद दिवस', en: 'Martyrs Day' },
  '11-07': { ne: 'प्रजातन्त्र दिवस', en: 'Democracy Day (Nepal)', holiday: true },
  '11-24': { ne: 'अन्तर्राष्ट्रिय महिला दिवस', en: 'International Women’s Day' },
};

// Fixed annual AD events by AD MM-DD
export const AD_FIXED_EVENTS: Record<string, { ne: string; en: string; holiday?: boolean }> = {
  '01-01': { ne: 'अंग्रेजी नयाँ वर्ष', en: 'English New Year' },
  '02-14': { ne: 'भ्यालेन्टाइन डे', en: 'Valentine’s Day' },
  '04-14': { ne: 'नयाँ वर्ष (अनुमानित)', en: 'Nepali New Year (approx.)' },
  '06-05': { ne: 'विश्व वातावरण दिवस', en: 'World Environment Day' },
  '12-25': { ne: 'क्रिसमस डे', en: 'Christmas Day', holiday: true },
};
