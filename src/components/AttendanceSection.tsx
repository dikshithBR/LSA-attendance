import {
  AlertCircle,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  Save,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useAcademyData } from '../context/AcademyDataContext';
import { useAuth } from '../context/AuthContext';
import { saveAttendanceSession } from '../lib/academyService';
import {
  ATTENDANCE_STATUS_LABELS,
  CATEGORY_LABELS,
  escapeCsvCell,
  formatIsoDateDisplay,
  getTodayIsoDate,
  type AttendanceRecordEntry,
  type AttendanceStatus,
  type BatchCategory,
} from '../lib/academyTypes';
import { parseFirestoreErrorMessage } from '../lib/firestoreError';

type AttendanceViewMode = 'mark' | 'history';
type CategoryFilter = 'all' | BatchCategory;

interface AttendanceSectionProps {
  initialBatchId?: string | null;
  onNavigateToBatches: () => void;
  onNavigateToStudents: () => void;
}

const STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'makeup', label: 'Make-up Session' },
];

export function AttendanceSection({
  initialBatchId,
  onNavigateToBatches,
  onNavigateToStudents,
}: AttendanceSectionProps) {
  const { firebaseUser, userProfile } = useAuth();
  const { batches, students, attendanceSessions } = useAcademyData();

  const activeBatches = useMemo(() => batches.filter((b) => b.active), [batches]);

  const [mode, setMode] = useState<AttendanceViewMode>('mark');
  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchId ?? '');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIsoDate());
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [sessionNote, setSessionNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // History filters
  const [historyCategory, setHistoryCategory] = useState<CategoryFilter>('all');
  const [historyBatchId, setHistoryBatchId] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (initialBatchId && batches.some((b) => b.id === initialBatchId)) {
      setSelectedBatchId(initialBatchId);
      setMode('mark');
    }
  }, [initialBatchId, batches]);

  useEffect(() => {
    if (!selectedBatchId && activeBatches.length > 0) {
      setSelectedBatchId(activeBatches[0].id);
    }
  }, [activeBatches, selectedBatchId]);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId],
  );

  const batchStudents = useMemo(
    () =>
      students
        .filter((s) => s.batchId === selectedBatchId && s.active)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedBatchId],
  );

  const existingSession = useMemo(() => {
    if (!selectedBatchId || !selectedDate) {
      return null;
    }
    return attendanceSessions.find((s) => s.id === `${selectedBatchId}_${selectedDate}`) ?? null;
  }, [attendanceSessions, selectedBatchId, selectedDate]);

  // Sync draft roll call whenever batch, date, students, or saved session changes
  useEffect(() => {
    const nextStatuses: Record<string, AttendanceStatus> = {};
    for (const student of batchStudents) {
      nextStatuses[student.id] = existingSession?.records[student.id]?.status ?? 'present';
    }
    setDraftStatuses(nextStatuses);
    setSessionNote(existingSession?.note ?? '');
    setNotice(null);
  }, [batchStudents, existingSession, selectedBatchId, selectedDate]);

  const draftCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let makeup = 0;
    for (const student of batchStudents) {
      const st = draftStatuses[student.id] ?? 'present';
      if (st === 'present') present += 1;
      else if (st === 'absent') absent += 1;
      else makeup += 1;
    }
    return {
      present,
      absent,
      makeup,
      total: batchStudents.length,
    };
  }, [batchStudents, draftStatuses]);

  const handleMarkAllPresent = () => {
    const next: Record<string, AttendanceStatus> = {};
    for (const student of batchStudents) {
      next[student.id] = 'present';
    }
    setDraftStatuses(next);
  };

  const handleSaveAttendance = async () => {
    if (!firebaseUser || !selectedBatch || batchStudents.length === 0) {
      return;
    }

    setSaving(true);
    setNotice(null);

    const records: Record<string, AttendanceRecordEntry> = {};
    for (const student of batchStudents) {
      records[student.id] = {
        status: draftStatuses[student.id] ?? 'present',
        studentName: student.fullName,
      };
    }

    const actorName =
      userProfile?.displayName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'LSA Staff';

    try {
      await saveAttendanceSession({
        batch: selectedBatch,
        date: selectedDate,
        records,
        note: sessionNote,
        actorUid: firebaseUser.uid,
        actorName,
      });
      setNotice({
        type: 'success',
        message: `Saved attendance for ${selectedBatch.name} on ${formatIsoDateDisplay(selectedDate)}.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        message: parseFirestoreErrorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredHistory = useMemo(() => {
    return attendanceSessions.filter((session) => {
      if (historyCategory !== 'all' && session.category !== historyCategory) return false;
      if (historyBatchId !== 'all' && session.batchId !== historyBatchId) return false;
      if (fromDate && session.date < fromDate) return false;
      if (toDate && session.date > toDate) return false;
      return true;
    });
  }, [attendanceSessions, historyCategory, historyBatchId, fromDate, toDate]);

  const historySummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let makeup = 0;
    let total = 0;
    for (const session of filteredHistory) {
      present += session.presentCount;
      absent += session.absentCount;
      makeup += session.makeupCount;
      total += session.totalCount;
    }
    const attendedRate = total > 0 ? Math.round(((present + makeup) / total) * 100) : 0;
    return {
      sessions: filteredHistory.length,
      present,
      absent,
      makeup,
      total,
      attendedRate,
    };
  }, [filteredHistory]);

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Batch',
      'Category',
      'Student Name',
      'Status',
      'Marked By',
      'Session Note',
    ];
    const rows: string[][] = [header];

    for (const session of filteredHistory) {
      const entries = Object.values(session.records).sort((a, b) =>
        a.studentName.localeCompare(b.studentName),
      );
      if (entries.length === 0) {
        rows.push([
          session.date,
          session.batchName,
          CATEGORY_LABELS[session.category],
          '',
          '',
          session.markedByName,
          session.note,
        ]);
      } else {
        for (const entry of entries) {
          rows.push([
            session.date,
            session.batchName,
            CATEGORY_LABELS[session.category],
            entry.studentName,
            ATTENDANCE_STATUS_LABELS[entry.status],
            session.markedByName,
            session.note,
          ]);
        }
      }
    }

    const csvContent =
      '\uFEFF' + rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lsa-attendance-${getTodayIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Attendance</h1>
          <p className="mt-1 text-sm text-slate-500">
            Record Present, Absent, or Make-up Session per batch and export attendance history.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Attendance views"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mark'}
            onClick={() => setMode('mark')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'mark'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mark Attendance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'history'}
            onClick={() => setMode('history')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            History &amp; Export
          </button>
        </div>
      </div>

      {mode === 'mark' ? (
        <div className="space-y-5">
          {activeBatches.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No active batches available</p>
              <p className="mt-1 text-sm text-slate-500">
                Create a Kids, Adults, or Elite batch first to start marking attendance.
              </p>
              <button
                type="button"
                onClick={onNavigateToBatches}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors"
              >
                Create Batch
              </button>
            </div>
          ) : (
            <>
              {/* Batch + Date Selector Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-2xl">
                  <div>
                    <label
                      htmlFor="attendance-batch"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Batch
                    </label>
                    <select
                      id="attendance-batch"
                      value={selectedBatchId}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                      className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                    >
                      {activeBatches.map((batch) => (
                        <option key={batch.id} value={batch.id}>
                          {CATEGORY_LABELS[batch.category]} — {batch.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="attendance-date"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Session Date
                    </label>
                    <input
                      id="attendance-date"
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                    />
                  </div>
                </div>

                {batchStudents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
                      <span className="text-emerald-700 font-medium">
                        Present: {draftCounts.present}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-red-700 font-medium">
                        Absent: {draftCounts.absent}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-amber-700 font-medium">
                        Make-up: {draftCounts.makeup}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleMarkAllPresent}
                      className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>All Present</span>
                    </button>
                  </div>
                )}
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
                    className="text-xs font-medium opacity-75 hover:opacity-100 whitespace-nowrap"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Student Roll Call Table */}
              {batchStudents.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No active students enrolled in {selectedBatch?.name ?? 'this batch'}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Add students to this batch so they appear in daily roll call.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateToStudents}
                    className="mt-4 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors"
                  >
                    Add Students
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {selectedBatch?.name} · {CATEGORY_LABELS[selectedBatch?.category ?? 'kids']} ·{' '}
                      {formatIsoDateDisplay(selectedDate)}
                    </span>
                    <span>
                      {existingSession
                        ? `Saved previously by ${existingSession.markedByName}`
                        : 'Not saved yet'}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {batchStudents.map((student) => {
                      const currentStatus = draftStatuses[student.id] ?? 'present';

                      return (
                        <div
                          key={student.id}
                          className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {student.fullName}
                            </p>
                            {(student.guardianName || student.phone) && (
                              <p className="text-xs text-slate-500 mt-0.5 truncate">
                                {[student.guardianName, student.phone].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>

                          <div
                            role="group"
                            aria-label={`Attendance status for ${student.fullName}`}
                            className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 self-start sm:self-auto"
                          >
                            {STATUS_OPTIONS.map((option) => {
                              const active = currentStatus === option.value;
                              const activeStyle =
                                option.value === 'present'
                                  ? 'bg-court-800 text-white'
                                  : option.value === 'absent'
                                    ? 'bg-red-700 text-white'
                                    : 'bg-amber-600 text-white';

                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  onClick={() =>
                                    setDraftStatuses((prev) => ({
                                      ...prev,
                                      [student.id]: option.value,
                                    }))
                                  }
                                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                    active
                                      ? activeStyle
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Session Note & Save Bar */}
                  <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <input
                      type="text"
                      maxLength={500}
                      value={sessionNote}
                      onChange={(e) => setSessionNote(e.target.value)}
                      placeholder="Optional session note (drills, court change, rain delay)"
                      aria-label="Session note"
                      className="flex-1 h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-court-800 focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => void handleSaveAttendance()}
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{existingSession ? 'Update Attendance' : 'Save Attendance'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* History & CSV Export Mode */
        <div className="space-y-5">
          {/* History Filters + CSV Button */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
              <div>
                <label
                  htmlFor="history-category"
                  className="block text-xs font-medium text-slate-600"
                >
                  Category
                </label>
                <select
                  id="history-category"
                  value={historyCategory}
                  onChange={(e) => {
                    setHistoryCategory(e.target.value as CategoryFilter);
                    setHistoryBatchId('all');
                  }}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="kids">Kids</option>
                  <option value="adults">Adults</option>
                  <option value="elite">Elite</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="history-batch"
                  className="block text-xs font-medium text-slate-600"
                >
                  Batch
                </label>
                <select
                  id="history-batch"
                  value={historyBatchId}
                  onChange={(e) => setHistoryBatchId(e.target.value)}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:border-court-800 focus:outline-none"
                >
                  <option value="all">All Batches</option>
                  {batches
                    .filter((b) => historyCategory === 'all' || b.category === historyCategory)
                    .map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="history-from" className="block text-xs font-medium text-slate-600">
                  From Date
                </label>
                <input
                  id="history-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="history-to" className="block text-xs font-medium text-slate-600">
                  To Date
                </label>
                <input
                  id="history-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1.5 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slate-900 focus:border-court-800 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredHistory.length === 0}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Summary Strip */}
          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            <div className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Sessions</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {historySummary.sessions}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Present</p>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                {historySummary.present}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Absent</p>
              <p className="mt-1 font-mono text-lg font-semibold text-red-700 tabular-nums">
                {historySummary.absent}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Make-up Sessions</p>
              <p className="mt-1 font-mono text-lg font-semibold text-amber-700 tabular-nums">
                {historySummary.makeup}
              </p>
            </div>
            <div className="p-4 sm:p-5 col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="mt-1 font-mono text-lg font-semibold text-court-800 tabular-nums">
                {historySummary.attendedRate}%
              </p>
            </div>
          </div>

          {/* History Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th scope="col" className="py-3 pl-6 pr-4 font-medium">
                      Date
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium">
                      Batch
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium">
                      Category
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                      Present
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                      Absent
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                      Make-up
                    </th>
                    <th scope="col" className="py-3 px-4 font-medium whitespace-nowrap">
                      Marked By
                    </th>
                    <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 px-6 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No attendance sessions found
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Try widening the date range or switch to Mark Attendance to record a
                          session.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((session) => {
                      const isExpanded = expandedSessionId === session.id;
                      const recordEntries = Object.entries(session.records).sort(([, a], [, b]) =>
                        a.studentName.localeCompare(b.studentName),
                      );

                      return (
                        <Fragment key={session.id}>
                          <tr className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 pl-6 pr-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSessionId(isExpanded ? null : session.id)
                                }
                                className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-800 hover:text-court-800 tabular-nums"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{formatIsoDateDisplay(session.date)}</span>
                              </button>
                            </td>
                            <td className="py-3.5 px-4 font-medium text-slate-900">
                              {session.batchName}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {CATEGORY_LABELS[session.category]}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                              {session.presentCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-red-700 tabular-nums">
                              {session.absentCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-amber-700 tabular-nums">
                              {session.makeupCount}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                              {session.markedByName}
                            </td>
                            <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBatchId(session.batchId);
                                  setSelectedDate(session.date);
                                  setMode('mark');
                                }}
                                className="text-xs font-medium text-court-800 hover:text-court-900"
                              >
                                Edit Session
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={8} className="px-6 py-4">
                                {session.note && (
                                  <p className="text-xs text-slate-600 mb-3">
                                    <span className="font-medium text-slate-800">Note:</span>{' '}
                                    {session.note}
                                  </p>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs">
                                  {recordEntries.map(([studentId, entry]) => (
                                    <div
                                      key={studentId}
                                      className="flex items-center justify-between py-1 border-b border-slate-200/70"
                                    >
                                      <span className="text-slate-800 truncate pr-2">
                                        {entry.studentName}
                                      </span>
                                      <span
                                        className={`font-medium shrink-0 ${
                                          entry.status === 'present'
                                            ? 'text-emerald-700'
                                            : entry.status === 'absent'
                                              ? 'text-red-700'
                                              : 'text-amber-700'
                                        }`}
                                      >
                                        {ATTENDANCE_STATUS_LABELS[entry.status]}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
