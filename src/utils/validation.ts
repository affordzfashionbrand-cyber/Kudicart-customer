/**
 * Shared field validation utilities and length limits for Kudicart-customer.
 */

export const CUSTOMER_LIMITS = {
  NAME_MAX: 120,
  EMAIL_MAX: 255,
  PHONE_LENGTH: 10,
  PINCODE_LENGTH: 6,
  ADDRESS_LINE_MAX: 255,
  LOCALITY_MAX: 100,
  CITY_MAX: 100,
  LABEL_MAX: 50,
  GSTIN_LENGTH: 15,
  GST_BUSINESS_MAX: 200,
  COUPON_MAX: 50,
  SUBJECT_MAX: 200,
  MESSAGE_MAX: 2000,
  REVIEW_MIN: 5,
  REVIEW_MAX: 500,
  SEARCH_MAX: 100,
} as const;

export const CUSTOMER_PATTERNS = {
  INDIAN_MOBILE_10: /^[6-9]\d{9}$/,
  INDIAN_PINCODE: /^[1-9]\d{5}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  GSTIN: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  COUPON_CODE: /^[A-Z0-9_-]{3,50}$/,
  OTP_6: /^\d{6}$/,
} as const;

export function normalizeIndianPhone10(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(0, 10);
}

export function isValidIndianPhone10(value: string): boolean {
  const digits = normalizeIndianPhone10(value);
  return (
    digits.length === CUSTOMER_LIMITS.PHONE_LENGTH &&
    CUSTOMER_PATTERNS.INDIAN_MOBILE_10.test(digits) &&
    !/^(\d)\1{9}$/.test(digits)
  );
}

export function isValidIndianPincode(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length === CUSTOMER_LIMITS.PINCODE_LENGTH && CUSTOMER_PATTERNS.INDIAN_PINCODE.test(digits);
}

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= CUSTOMER_LIMITS.EMAIL_MAX && CUSTOMER_PATTERNS.EMAIL.test(trimmed);
}

export function isValidGstin(value: string): boolean {
  const clean = value.trim().toUpperCase();
  return clean.length === CUSTOMER_LIMITS.GSTIN_LENGTH && CUSTOMER_PATTERNS.GSTIN.test(clean);
}

export function isValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  if (lat === undefined || lat === null || lng === undefined || lng === null) return false;
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}
