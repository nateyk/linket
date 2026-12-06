/**
 * Optional buyer phone: normalize Ethiopian domestic numbers and explicitly
 * international numbers without guessing the country of arbitrary local numbers.
 * This checks numbering syntax, not subscriber existence or ownership.
 */
export function normalizeBuyerPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!/^[+0-9\s().-]+$/.test(trimmed)) return null;

  let phone = trimmed.replace(/[\s().-]/g, '');
  if (phone.startsWith('00')) {
    phone = '+' + phone.slice(2);
  } else if (/^0[1-9]\d{8}$/.test(phone)) {
    phone = '+251' + phone.slice(1);
  } else if (/^[79]\d{8}$/.test(phone)) {
    phone = '+251' + phone;
  } else if (/^251[1-9]\d{8}$/.test(phone)) {
    phone = '+' + phone;
  }

  if (!/^\+[1-9]\d{6,14}$/.test(phone)) return null;
  if (phone.startsWith('+251') && !/^\+251[1-9]\d{8}$/.test(phone)) return null;
  return phone;
}
