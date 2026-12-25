/**
 * WhatsApp click-to-chat links: tidy a phone number the way people type it
 * (0812-…, +62 812 …, 62…, with spaces, dots or brackets) into the digits-only
 * international form wa.me wants, and build the link with a pre-filled message.
 * Pure.
 */

export interface Country { iso: string; code: string; en: string; id: string }

/** Dial codes offered in the picker; Indonesia first (the default). */
export const COUNTRIES: Country[] = [
  { iso: 'ID', code: '62', en: 'Indonesia', id: 'Indonesia' },
  { iso: 'MY', code: '60', en: 'Malaysia', id: 'Malaysia' },
  { iso: 'SG', code: '65', en: 'Singapore', id: 'Singapura' },
  { iso: 'BN', code: '673', en: 'Brunei', id: 'Brunei' },
  { iso: 'TL', code: '670', en: 'Timor-Leste', id: 'Timor Leste' },
  { iso: 'PH', code: '63', en: 'Philippines', id: 'Filipina' },
  { iso: 'TH', code: '66', en: 'Thailand', id: 'Thailand' },
  { iso: 'VN', code: '84', en: 'Vietnam', id: 'Vietnam' },
  { iso: 'AU', code: '61', en: 'Australia', id: 'Australia' },
  { iso: 'JP', code: '81', en: 'Japan', id: 'Jepang' },
  { iso: 'KR', code: '82', en: 'South Korea', id: 'Korea Selatan' },
  { iso: 'CN', code: '86', en: 'China', id: 'Tiongkok' },
  { iso: 'HK', code: '852', en: 'Hong Kong', id: 'Hong Kong' },
  { iso: 'TW', code: '886', en: 'Taiwan', id: 'Taiwan' },
  { iso: 'IN', code: '91', en: 'India', id: 'India' },
  { iso: 'SA', code: '966', en: 'Saudi Arabia', id: 'Arab Saudi' },
  { iso: 'AE', code: '971', en: 'United Arab Emirates', id: 'Uni Emirat Arab' },
  { iso: 'QA', code: '974', en: 'Qatar', id: 'Qatar' },
  { iso: 'TR', code: '90', en: 'Turkey', id: 'Turki' },
  { iso: 'EG', code: '20', en: 'Egypt', id: 'Mesir' },
  { iso: 'NL', code: '31', en: 'Netherlands', id: 'Belanda' },
  { iso: 'DE', code: '49', en: 'Germany', id: 'Jerman' },
  { iso: 'GB', code: '44', en: 'United Kingdom', id: 'Inggris' },
  { iso: 'FR', code: '33', en: 'France', id: 'Prancis' },
  { iso: 'US', code: '1', en: 'United States / Canada', id: 'Amerika Serikat / Kanada' },
  { iso: 'BR', code: '55', en: 'Brazil', id: 'Brasil' },
];

export type PhoneError = 'empty' | 'letters' | 'tooShort' | 'tooLong';
export type PhoneResult =
  | { ok: true; number: string; mobile?: boolean }
  | { ok: false; error: PhoneError };

/**
 * Normalise a typed phone number to E.164 digits (no "+"). `country` is the
 * dial code used when the number is written the local way (default 62).
 * For Indonesia, `mobile` says whether it looks like a mobile number (8…),
 * since WhatsApp normally lives on one.
 */
export function normalizePhone(input: string, country = '62'): PhoneResult {
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: false, error: 'empty' };
  if (/[a-z]/i.test(raw)) return { ok: false, error: 'letters' };
  let digits = raw.replace(/\D/g, '');
  if (!digits) return { ok: false, error: 'empty' };

  const international = /^\D*\+/.test(raw) || digits.startsWith('00');
  if (digits.startsWith('00')) digits = digits.slice(2);

  let number: string;
  if (international) {
    number = digits;
  } else if (digits.startsWith('0')) {
    number = country + digits.replace(/^0+/, '');
  } else if (digits.startsWith(country) && digits.length - country.length >= 7) {
    number = digits;
  } else {
    number = country + digits;
  }
  // "+62 0812…": a trunk zero typed after the country code.
  if (number.startsWith('620')) number = '62' + number.slice(2).replace(/^0+/, '');

  const isId = number.startsWith('62');
  const min = isId ? 10 : 8;
  if (number.length < min) return { ok: false, error: 'tooShort' };
  if (number.length > 15) return { ok: false, error: 'tooLong' };
  return isId ? { ok: true, number, mobile: number[2] === '8' } : { ok: true, number };
}

/** https://wa.me/<number>[?text=<URL-encoded message>] */
export function waLink(number: string, message = ''): string {
  const base = `https://wa.me/${number}`;
  return message.trim() ? `${base}?text=${encodeURIComponent(message)}` : base;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A self-contained HTML button (inline styles) that opens the chat. */
export function waButtonHtml(link: string, label: string): string {
  return `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer" ` +
    `style="display:inline-block;padding:12px 20px;background:#25D366;color:#fff;font:600 16px/1.2 system-ui,sans-serif;border-radius:999px;text-decoration:none">` +
    `${esc(label)}</a>`;
}
