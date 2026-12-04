import type { Timestamp } from 'firebase/firestore';

export type BatchCategory = 'kids' | 'adults' | 'elite';

export const CATEGORY_ORDER: readonly BatchCategory[] = ['kids', 'adults', 'elite'] as const;

export const CATEGORY_LABELS: Record<BatchCategory, string> = {
  kids: 'Kids',
  adults: 'Adults',
  elite: 'Elite',
};

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export type AttendanceStatus = 'present' | 'absent' | 'makeup';

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  makeup: 'Make-up Session',
};

export type PaymentMethod = '' | 'upi' | 'cash' | 'bank_transfer' | 'card';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  '': 'Not set',
  upi: 'UPI',
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
};

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export interface Batch {
  id: string;
  name: string;
  category: BatchCategory;
  days: WeekDay[];
  startTime: string;
  endTime: string;
  court: string;
  coachName: string;
  capacity: number;
  active: boolean;
  createdByUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Student {
  id: string;
  fullName: string;
  category: BatchCategory;
  batchId: string;
  guardianName: string;
  phone: string;
  joinDate: string; // YYYY-MM-DD
  active: boolean;
  notes: string;
  createdByUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AttendanceRecordEntry {
  status: AttendanceStatus;
  studentName: string;
}

export interface AttendanceSession {
  id: string; // {batchId}_{YYYY-MM-DD}
  batchId: string;
  batchName: string;
  category: BatchCategory;
  date: string; // YYYY-MM-DD
  records: Record<string, AttendanceRecordEntry>;
  presentCount: number;
  absentCount: number;
  makeupCount: number;
  totalCount: number;
  note: string;
  markedByUid: string;
  markedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeeSettings {
  kidsFee: number;
  adultsFee: number;
  eliteFee: number;
  currency: CurrencyCode;
  updatedByUid: string;
  updatedAt: Timestamp | null;
}

export const DEFAULT_FEE_SETTINGS: Omit<FeeSettings, 'updatedByUid' | 'updatedAt'> = {
  kidsFee: 2500,
  adultsFee: 3000,
  eliteFee: 5000,
  currency: 'INR',
};

export interface FeeRecord {
  id: string; // {YYYY-MM}_{studentId}
  month: string; // YYYY-MM
  studentId: string;
  studentName: string;
  batchId: string;
  category: BatchCategory;
  amount: number;
  status: 'paid' | 'pending';
  paymentMethod: PaymentMethod;
  paidAt: string; // YYYY-MM-DD or ''
  note: string;
  updatedByUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatIsoDateDisplay(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    return monthKey;
  }
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getCategoryFeeRate(
  category: BatchCategory,
  settings: Pick<FeeSettings, 'kidsFee' | 'adultsFee' | 'eliteFee'>,
): number {
  switch (category) {
    case 'kids':
      return settings.kidsFee;
    case 'adults':
      return settings.adultsFee;
    case 'elite':
      return settings.eliteFee;
  }
}

export function formatTime12h(time24: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!match) {
    return time24;
  }
  const hourNum = Number(match[1]);
  const minutes = match[2];
  const suffix = hourNum >= 12 ? 'PM' : 'AM';
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${hour12}:${minutes} ${suffix}`;
}

export function buildWhatsAppFeeReminder(params: {
  studentName: string;
  guardianName?: string;
  category: BatchCategory;
  batchName: string;
  month: string;
  amount: number;
  currency: CurrencyCode;
}): string {
  const greetingName = params.guardianName?.trim() || params.studentName;
  const formattedAmount = formatCurrency(params.amount, params.currency);
  const monthLabel = formatMonthLabel(params.month);
  const categoryLabel = CATEGORY_LABELS[params.category];

  return [
    `Hello ${greetingName},`,
    '',
    `This is a gentle reminder from LSA Badminton Academy regarding the monthly training fee for ${params.studentName}.`,
    '',
    `Category: ${categoryLabel}`,
    `Batch: ${params.batchName}`,
    `Month: ${monthLabel}`,
    `Amount Due: ${formattedAmount}`,
    '',
    'Please share the payment confirmation once completed. Thank you!',
  ].join('\n');
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
