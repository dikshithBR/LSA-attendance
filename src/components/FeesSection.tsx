import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Pencil,
  Save,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAcademyData } from '../context/AcademyDataContext';
import { useAuth } from '../context/AuthContext';
import { saveFeeSettings, upsertFeeRecord } from '../lib/academyService';
import {
  buildWhatsAppFeeReminder,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatCurrency,
  formatIsoDateDisplay,
  formatMonthLabel,
  getCategoryFeeRate,
  getCurrentMonthKey,
  getTodayIsoDate,
  PAYMENT_METHOD_LABELS,
  type BatchCategory,
  type CurrencyCode,
  type FeeRecord,
  type PaymentMethod,
  type Student,
} from '../lib/academyTypes';
import { parseFirestoreErrorMessage } from '../lib/firestoreError';

type CategoryFilter = 'all' | BatchCategory;
type PaymentStatusFilter = 'all' | 'paid' | 'pending';

interface FeesSectionProps {
  onNavigateToStudents: () => void;
}

interface StudentLedgerRow {
  student: Student;
  batchName: string;
  record: FeeRecord | null;
  amount: number;
  status: 'paid' | 'pending';
  paymentMethod: PaymentMethod;
  paidAt: string;
  note: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function FeesSection({ onNavigateToStudents }: FeesSectionProps) {
  const { firebaseUser } = useAuth();
  const { batches, students, feeSettings, feeRecords, feesLoading } = useAcademyData();

  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Editable monthly category rates
  const [kidsFeeInput, setKidsFeeInput] = useState(String(feeSettings.kidsFee));
  const [adultsFeeInput, setAdultsFeeInput] = useState(String(feeSettings.adultsFee));
  const [eliteFeeInput, setEliteFeeInput] = useState(String(feeSettings.eliteFee));
  const [currencyInput, setCurrencyInput] = useState<CurrencyCode>(feeSettings.currency);
  const [savingRates, setSavingRates] = useState(false);

  // Payment modal
  const [modalRow, setModalRow] = useState<StudentLedgerRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payStatus, setPayStatus] = useState<'paid' | 'pending'>('paid');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payDate, setPayDate] = useState(getTodayIsoDate());
  const [payNote, setPayNote] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null);
  const [copiedStudentId, setCopiedStudentId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    setKidsFeeInput(String(feeSettings.kidsFee));
    setAdultsFeeInput(String(feeSettings.adultsFee));
    setEliteFeeInput(String(feeSettings.eliteFee));
    setCurrencyInput(feeSettings.currency);
  }, [feeSettings]);

  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);
  const activeStudents = useMemo(() => students.filter((s) => s.active), [students]);

  const monthRecordsByStudent = useMemo(() => {
    const map = new Map<string, FeeRecord>();
    for (const record of feeRecords) {
      if (record.month === selectedMonth) {
        map.set(record.studentId, record);
      }
    }
    return map;
  }, [feeRecords, selectedMonth]);

  const ledgerRows = useMemo<StudentLedgerRow[]>(() => {
    return activeStudents.map((student) => {
      const record = monthRecordsByStudent.get(student.id) ?? null;
      const defaultRate = getCategoryFeeRate(student.category, feeSettings);
      return {
        student,
        batchName: batchMap.get(student.batchId)?.name ?? 'Unknown batch',
        record,
        amount: record ? record.amount : defaultRate,
        status: record?.status ?? 'pending',
        paymentMethod: record?.paymentMethod ?? '',
        paidAt: record?.paidAt ?? '',
        note: record?.note ?? '',
      };
    });
  }, [activeStudents, monthRecordsByStudent, feeSettings, batchMap]);

  // Bifurcated category summary (Kids, Adults, Elite, Total)
  const bifurcation = useMemo(() => {
    const rows = CATEGORY_ORDER.map((category) => {
      const catRows = ledgerRows.filter((row) => row.student.category === category);
      let expected = 0;
      let collected = 0;
      let paidCount = 0;
      let pendingCount = 0;

      for (const row of catRows) {
        expected += row.amount;
        if (row.status === 'paid') {
          collected += row.amount;
          paidCount += 1;
        } else {
          pendingCount += 1;
        }
      }

      const pending = Math.max(0, expected - collected);
      const ratePct = expected > 0 ? Math.round((collected / expected) * 100) : 0;

      return {
        category,
        studentCount: catRows.length,
        monthlyRate: getCategoryFeeRate(category, feeSettings),
        expected,
        collected,
        pending,
        paidCount,
        pendingCount,
        ratePct,
      };
    });

    const totalStudents = rows.reduce((sum, r) => sum + r.studentCount, 0);
    const totalExpected = rows.reduce((sum, r) => sum + r.expected, 0);
    const totalCollected = rows.reduce((sum, r) => sum + r.collected, 0);
    const totalPending = Math.max(0, totalExpected - totalCollected);
    const totalPaidCount = rows.reduce((sum, r) => sum + r.paidCount, 0);
    const totalPendingCount = rows.reduce((sum, r) => sum + r.pendingCount, 0);
    const totalRatePct = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

    return {
      categories: rows,
      totals: {
        studentCount: totalStudents,
        expected: totalExpected,
        collected: totalCollected,
        pending: totalPending,
        paidCount: totalPaidCount,
        pendingCount: totalPendingCount,
        ratePct: totalRatePct,
      },
    };
  }, [ledgerRows, feeSettings]);

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerRows.filter((row) => {
      if (categoryFilter !== 'all' && row.student.category !== categoryFilter) return false;
      if (batchFilter !== 'all' && row.student.batchId !== batchFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.student.fullName.toLowerCase().includes(q) ||
        row.student.guardianName.toLowerCase().includes(q) ||
        row.student.phone.toLowerCase().includes(q) ||
        row.batchName.toLowerCase().includes(q)
      );
    });
  }, [ledgerRows, categoryFilter, batchFilter, statusFilter, searchQuery]);

  const handleSaveRates = async (event: FormEvent) => {
    event.preventDefault();
    if (!firebaseUser) {
      return;
    }

    const kidsNum = Number(kidsFeeInput);
    const adultsNum = Number(adultsFeeInput);
    const eliteNum = Number(eliteFeeInput);

    if (
      !Number.isFinite(kidsNum) ||
      kidsNum < 0 ||
      !Number.isFinite(adultsNum) ||
      adultsNum < 0 ||
      !Number.isFinite(eliteNum) ||
      eliteNum < 0
    ) {
      setNotice({ type: 'error', message: 'Monthly fee rates must be valid non-negative numbers.' });
      return;
    }

    setSavingRates(true);
    setNotice(null);
    try {
      await saveFeeSettings({
        kidsFee: kidsNum,
        adultsFee: adultsNum,
        eliteFee: eliteNum,
        currency: currencyInput,
        actorUid: firebaseUser.uid,
      });
      setNotice({
        type: 'success',
        message: 'Saved monthly fee rates for Kids, Adults, and Elite.',
      });
    } catch (error) {
      setNotice({ type: 'error', message: parseFirestoreErrorMessage(error) });
    } finally {
      setSavingRates(false);
    }
  };

  const openPaymentModal = (row: StudentLedgerRow, defaultStatus: 'paid' | 'pending') => {
    setModalRow(row);
    setPayAmount(String(row.amount));
    setPayStatus(defaultStatus);
    setPayMethod(row.paymentMethod || 'upi');
    setPayDate(row.paidAt || getTodayIsoDate());
    setPayNote(row.note);
    setModalError(null);
  };

  const handleSavePayment = async (event: FormEvent) => {
    event.preventDefault();
    if (!firebaseUser || !modalRow) {
      return;
    }
    const amountNum = Number(payAmount);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      setModalError('Please enter a valid fee amount.');
      return;
    }

    setSavingPayment(true);
    setModalError(null);
    setNotice(null);

    try {
      await upsertFeeRecord({
        month: selectedMonth,
        student: modalRow.student,
        amount: amountNum,
        status: payStatus,
        paymentMethod: payStatus === 'paid' ? payMethod : '',
        paidAt: payStatus === 'paid' ? payDate : '',
        note: payNote,
        actorUid: firebaseUser.uid,
      });
      setNotice({
        type: 'success',
        message:
          payStatus === 'paid'
            ? `Recorded ${formatCurrency(amountNum, feeSettings.currency)} payment for ${modalRow.student.fullName}.`
            : `Marked ${modalRow.student.fullName} as pending for ${formatMonthLabel(selectedMonth)}.`,
      });
      setModalRow(null);
    } catch (error) {
      setModalError(parseFirestoreErrorMessage(error));
    } finally {
      setSavingPayment(false);
    }
  };

  const handleQuickMarkPending = async (row: StudentLedgerRow) => {
    if (!firebaseUser) {
      return;
    }
    setUpdatingStudentId(row.student.id);
    setNotice(null);
    try {
      await upsertFeeRecord({
        month: selectedMonth,
        student: row.student,
        amount: row.amount,
        status: 'pending',
        paymentMethod: '',
        paidAt: '',
        note: row.note,
        actorUid: firebaseUser.uid,
      });
      setNotice({
        type: 'success',
        message: `Marked ${row.student.fullName} as pending for ${formatMonthLabel(selectedMonth)}.`,
      });
    } catch (error) {
      setNotice({ type: 'error', message: parseFirestoreErrorMessage(error) });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const handleCopyReminder = async (row: StudentLedgerRow) => {
    const message = buildWhatsAppFeeReminder({
      studentName: row.student.fullName,
      guardianName: row.student.guardianName,
      category: row.student.category,
      batchName: row.batchName,
      month: selectedMonth,
      amount: row.amount,
      currency: feeSettings.currency,
    });

    const copied = await copyTextToClipboard(message);
    if (copied) {
      setCopiedStudentId(row.student.id);
      setNotice({
        type: 'success',
        message: `Copied WhatsApp fee reminder for ${row.student.fullName}${
          row.student.phone ? ` (${row.student.phone})` : ''
        }. Paste directly into WhatsApp.`,
      });
      window.setTimeout(() => {
        setCopiedStudentId((prev) => (prev === row.student.id ? null : prev));
      }, 2200);
    } else {
      setNotice({
        type: 'error',
        message: 'Could not access clipboard automatically. Please check browser permissions.',
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + Month Picker */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Fee Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Monthly fee bifurcation across Kids, Adults, and Elite with paid/pending tracking and
            WhatsApp reminders.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <label htmlFor="fee-month" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Billing Month
          </label>
          <input
            id="fee-month"
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
          />
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'error' ? (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-court-800 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium opacity-75 hover:opacity-100 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Monthly Category Rate Settings */}
      <section aria-labelledby="category-rates-heading" className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 id="category-rates-heading" className="text-base font-semibold text-slate-900">
              Monthly Fee Structure
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Set the default monthly fee rate for each program category. Individual student amounts
              can still be adjusted when recording payment.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSaveRates(e)}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label htmlFor="rate-kids" className="block text-xs font-medium text-slate-600">
              Kids Monthly Fee
            </label>
            <input
              id="rate-kids"
              type="number"
              min={0}
              max={1000000}
              required
              value={kidsFeeInput}
              onChange={(e) => setKidsFeeInput(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:border-court-800 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rate-adults" className="block text-xs font-medium text-slate-600">
              Adults Monthly Fee
            </label>
            <input
              id="rate-adults"
              type="number"
              min={0}
              max={1000000}
              required
              value={adultsFeeInput}
              onChange={(e) => setAdultsFeeInput(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:border-court-800 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rate-elite" className="block text-xs font-medium text-slate-600">
              Elite Monthly Fee
            </label>
            <input
              id="rate-elite"
              type="number"
              min={0}
              max={1000000}
              required
              value={eliteFeeInput}
              onChange={(e) => setEliteFeeInput(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:border-court-800 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rate-currency" className="block text-xs font-medium text-slate-600">
              Currency
            </label>
            <select
              id="rate-currency"
              value={currencyInput}
              onChange={(e) => setCurrencyInput(e.target.value as CurrencyCode)}
              className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={savingRates}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {savingRates ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Save Rates</span>
          </button>
        </form>
      </section>

      {/* Bifurcated Summary: Kids vs Adults vs Elite */}
      <section aria-labelledby="bifurcation-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="bifurcation-heading" className="text-lg font-semibold tracking-tight text-slate-900">
            Category Bifurcation — {formatMonthLabel(selectedMonth)}
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {bifurcation.totals.paidCount} paid · {bifurcation.totals.pendingCount} pending
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                    Category
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Students
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Monthly Rate
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Expected
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Collected
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Pending
                  </th>
                  <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                    Collection %
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {bifurcation.categories.map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 pl-6 pr-4 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryFilter(
                            categoryFilter === row.category ? 'all' : row.category,
                          )
                        }
                        className="hover:text-court-800 transition-colors"
                      >
                        {CATEGORY_LABELS[row.category]}
                      </button>
                      <span className="ml-2 text-xs text-slate-400 font-normal tabular-nums">
                        ({row.paidCount}/{row.studentCount} paid)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {row.studentCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                      {formatCurrency(row.monthlyRate, feeSettings.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                      {formatCurrency(row.expected, feeSettings.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-emerald-700 font-medium tabular-nums">
                      {formatCurrency(row.collected, feeSettings.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-amber-700 font-medium tabular-nums">
                      {formatCurrency(row.pending, feeSettings.currency)}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-right font-mono text-slate-800 tabular-nums">
                      {row.ratePct}%
                    </td>
                  </tr>
                ))}

                <tr className="bg-slate-50/80 border-t border-slate-200 font-semibold text-slate-900">
                  <td className="py-3.5 pl-6 pr-4">Academy Total</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {bifurcation.totals.studentCount}
                  </td>
                  <td className="py-3.5 px-4 text-right text-slate-400">—</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatCurrency(bifurcation.totals.expected, feeSettings.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-court-800 tabular-nums">
                    {formatCurrency(bifurcation.totals.collected, feeSettings.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-amber-700 tabular-nums">
                    {formatCurrency(bifurcation.totals.pending, feeSettings.currency)}
                  </td>
                  <td className="py-3.5 pl-4 pr-6 text-right font-mono tabular-nums">
                    {bifurcation.totals.ratePct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Student Monthly Fee Ledger */}
      <section aria-labelledby="student-ledger-heading" className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <h2 id="student-ledger-heading" className="text-lg font-semibold tracking-tight text-slate-900">
            Student Payment Ledger
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Filter fee ledger by category"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
            >
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'kids', label: 'Kids' },
                  { key: 'adults', label: 'Adults' },
                  { key: 'elite', label: 'Elite' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(item.key);
                    setBatchFilter('all');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === item.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter ledger by batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="h-10 px-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 focus:border-court-800 focus:outline-none"
            >
              <option value="all">All Batches</option>
              {batches
                .filter((b) => categoryFilter === 'all' || b.category === categoryFilter)
                .map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                  </option>
                ))}
            </select>

            <div
              role="group"
              aria-label="Filter by payment status"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
            >
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'pending', label: 'Pending' },
                  { key: 'paid', label: 'Paid' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === item.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student"
                aria-label="Search student fee ledger"
                className="w-full sm:w-48 h-10 pl-9 pr-8 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-court-800 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                    Student
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                    Category &amp; Batch
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Fee Amount
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {feesLoading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 pl-6 pr-4">
                        <div className="h-4 w-36 bg-slate-200 rounded" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-32 bg-slate-100 rounded" />
                      </td>
                      <td className="py-4 px-4 text-right">
                        <div className="h-4 w-16 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-24 bg-slate-100 rounded" />
                      </td>
                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="h-8 w-44 bg-slate-100 rounded ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 px-6 text-center">
                      <p className="text-sm font-medium text-slate-900">
                        {activeStudents.length === 0
                          ? 'No active students to bill yet'
                          : 'No students match your current filter'}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {activeStudents.length === 0
                          ? 'Enroll students into Kids, Adults, or Elite batches to track monthly fees.'
                          : 'Clear active search or status filters to see the full ledger.'}
                      </p>
                      {activeStudents.length === 0 && (
                        <button
                          type="button"
                          onClick={onNavigateToStudents}
                          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors"
                        >
                          Go to Students
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((row) => {
                    const isUpdating = updatingStudentId === row.student.id;
                    const isCopied = copiedStudentId === row.student.id;

                    return (
                      <tr key={row.student.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 pl-6 pr-4">
                          <p className="font-medium text-slate-900">{row.student.fullName}</p>
                          {(row.student.guardianName || row.student.phone) && (
                            <p className="text-xs text-slate-500 mt-0.5">
                              {[row.student.guardianName, row.student.phone]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="text-sm font-medium text-slate-800">
                            {CATEGORY_LABELS[row.student.category]}
                          </p>
                          <p className="text-xs text-slate-500">{row.batchName}</p>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.amount, feeSettings.currency)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {row.status === 'paid' ? (
                            <div>
                              <p className="text-sm font-medium text-emerald-700">Paid</p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums">
                                {[
                                  row.paymentMethod
                                    ? PAYMENT_METHOD_LABELS[row.paymentMethod]
                                    : '',
                                  row.paidAt ? formatIsoDateDisplay(row.paidAt) : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'Recorded'}
                              </p>
                            </div>
                          ) : (
                            <div>
                              <p className="text-sm font-medium text-amber-700">Pending</p>
                              <p className="text-xs text-slate-400">
                                {formatMonthLabel(selectedMonth)}
                              </p>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {row.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyReminder(row)}
                                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-court-800" aria-hidden="true" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                      <span>WhatsApp Reminder</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(row, 'paid')}
                                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  <span>Mark Paid</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(row, 'paid')}
                                  aria-label={`Edit payment for ${row.student.fullName}`}
                                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => void handleQuickMarkPending(row)}
                                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100/80 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                                >
                                  {isUpdating ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>Mark Pending</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Payment Recording Modal */}
      {modalRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="payment-modal-title" className="text-base font-semibold text-slate-900">
                  Record Monthly Fee
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalRow.student.fullName} · {CATEGORY_LABELS[modalRow.student.category]} ·{' '}
                  {formatMonthLabel(selectedMonth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRow(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePayment(e)} className="p-6 space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-slate-700">Payment Status</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayStatus('paid')}
                    className={`h-10 rounded-lg text-sm font-medium border transition-colors ${
                      payStatus === 'paid'
                        ? 'bg-court-800 text-white border-court-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayStatus('pending')}
                    className={`h-10 rounded-lg text-sm font-medium border transition-colors ${
                      payStatus === 'pending'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Pending
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pay-amount" className="block text-xs font-medium text-slate-700">
                  Amount ({feeSettings.currency})
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min={0}
                  max={1000000}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              {payStatus === 'paid' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pay-method" className="block text-xs font-medium text-slate-700">
                      Payment Method
                    </label>
                    <select
                      id="pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="card">Card</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pay-date" className="block text-xs font-medium text-slate-700">
                      Payment Date
                    </label>
                    <input
                      id="pay-date"
                      type="date"
                      required
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="pay-note" className="block text-xs font-medium text-slate-700">
                  Reference / Note (optional)
                </label>
                <input
                  id="pay-note"
                  type="text"
                  maxLength={300}
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="UPI transaction ID, sibling discount, receipt #"
                  className="mt-1.5 w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalRow(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors disabled:opacity-60"
                >
                  {savingPayment && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Save Payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
