import { ArrowRight, CalendarCheck2, IndianRupee, Layers, Users } from 'lucide-react';
import { useMemo } from 'react';
import { useAcademyData } from '../context/AcademyDataContext';
import { useAuth } from '../context/AuthContext';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatCurrency,
  formatIsoDateDisplay,
  formatMonthLabel,
  getCategoryFeeRate,
  getCurrentMonthKey,
  getTodayIsoDate,
} from '../lib/academyTypes';
import { formatRoleLabel, formatShortDate, formatTimestamp } from '../lib/userService';
import { UserAvatar } from './UserAvatar';

export type WorkspaceTab = 'overview' | 'attendance' | 'batches' | 'students' | 'fees' | 'access';

interface OverviewSectionProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

export function OverviewSection({ onNavigate }: OverviewSectionProps) {
  const { firebaseUser, userProfile, isAdmin, isPrimaryAdmin } = useAuth();
  const {
    batches,
    students,
    attendanceSessions,
    feeSettings,
    feeRecords,
    batchesLoading,
    studentsLoading,
    attendanceLoading,
    feesLoading,
  } = useAcademyData();

  const today = getTodayIsoDate();
  const currentMonth = getCurrentMonthKey();

  const stats = useMemo(() => {
    const activeBatches = batches.filter((b) => b.active);
    const activeStudents = students.filter((s) => s.active);
    const todaySessions = attendanceSessions.filter((s) => s.date === today);

    const byCategory = CATEGORY_ORDER.map((category) => {
      const catBatches = activeBatches.filter((b) => b.category === category);
      const catStudents = activeStudents.filter((s) => s.category === category);
      return {
        category,
        batchesCount: catBatches.length,
        studentsCount: catStudents.length,
      };
    });

    // Admin-only monthly fee summary
    const monthRecordsMap = new Map(
      feeRecords.filter((r) => r.month === currentMonth).map((r) => [r.studentId, r]),
    );
    let expectedFees = 0;
    let collectedFees = 0;
    let pendingCount = 0;

    if (isAdmin) {
      for (const student of activeStudents) {
        const record = monthRecordsMap.get(student.id);
        const amount = record ? record.amount : getCategoryFeeRate(student.category, feeSettings);
        expectedFees += amount;
        if (record?.status === 'paid') {
          collectedFees += amount;
        } else {
          pendingCount += 1;
        }
      }
    }

    return {
      activeBatchesCount: activeBatches.length,
      activeStudentsCount: activeStudents.length,
      todaySessionsCount: todaySessions.length,
      todayPresentCount: todaySessions.reduce((acc, s) => acc + s.presentCount, 0),
      todayMakeupCount: todaySessions.reduce((acc, s) => acc + s.makeupCount, 0),
      byCategory,
      expectedFees,
      collectedFees,
      pendingFees: Math.max(0, expectedFees - collectedFees),
      pendingCount,
    };
  }, [batches, students, attendanceSessions, feeRecords, feeSettings, today, currentMonth, isAdmin]);

  if (!firebaseUser) {
    return null;
  }

  const displayName =
    userProfile?.displayName ||
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'LSA Staff';
  const email = userProfile?.email || firebaseUser.email || '';
  const photoURL = userProfile?.photoURL || firebaseUser.photoURL || '';
  const role = userProfile?.role ?? (isPrimaryAdmin ? 'primary_admin' : 'member');

  const isLoadingCore = batchesLoading || studentsLoading || attendanceLoading;

  return (
    <div className="space-y-8">
      {/* Welcome to LSA Header */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 sm:px-8 py-6 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar name={displayName} email={email} photoURL={photoURL} size="lg" />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                Welcome to LSA
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                <span className="font-medium text-slate-900">{displayName}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="truncate">{email}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-medium text-court-800">{formatRoleLabel(role)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Mark Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('batches')}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Manage Batches</span>
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 px-6 sm:px-8 py-3.5 bg-slate-50/50 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            Today: {formatIsoDateDisplay(today)}
          </span>
          <span className="font-mono tabular-nums">
            Last sign-in: {formatTimestamp(userProfile?.lastLoginAt)} · Joined{' '}
            {formatShortDate(userProfile?.createdAt)}
          </span>
        </div>
      </section>

      {/* Academy KPI Strip */}
      <section aria-label="Academy summary">
        <div
          className={`bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 ${
            isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } divide-y sm:divide-y-0 sm:divide-x divide-slate-100`}
        >
          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Active Batches</p>
              <Layers className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {isLoadingCore ? '—' : stats.activeBatchesCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {stats.byCategory
                .map((c) => `${CATEGORY_LABELS[c.category]}: ${c.batchesCount}`)
                .join(' · ')}
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Active Students</p>
              <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {isLoadingCore ? '—' : stats.activeStudentsCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {stats.byCategory
                .map((c) => `${CATEGORY_LABELS[c.category]}: ${c.studentsCount}`)
                .join(' · ')}
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Roll Call</p>
              <CalendarCheck2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {isLoadingCore ? '—' : `${stats.todaySessionsCount} / ${stats.activeBatchesCount}`}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {stats.todayPresentCount} present · {stats.todayMakeupCount} make-up
            </p>
          </div>

          {isAdmin && (
            <div className="p-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {formatMonthLabel(currentMonth)} Fees
                </p>
                <IndianRupee className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-court-800 tabular-nums">
                {feesLoading ? '—' : formatCurrency(stats.collectedFees, feeSettings.currency)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {formatCurrency(stats.pendingFees, feeSettings.currency)} pending ({stats.pendingCount}{' '}
                student{stats.pendingCount === 1 ? '' : 's'})
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Program Category Breakdown Table (Kids, Adults, Elite) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              Programs Overview
            </h2>
            <p className="text-sm text-slate-500">
              Live enrollment and schedule distribution across Kids, Adults, and Elite.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-court-800 hover:text-court-900 whitespace-nowrap shrink-0"
          >
            <span>Open Student Roster</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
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
                    Active Batches
                  </th>
                  <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                    Enrolled Students
                  </th>
                  {isAdmin && (
                    <th scope="col" className="py-3 px-4 font-medium text-right whitespace-nowrap">
                      Monthly Fee Rate
                    </th>
                  )}
                  <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stats.byCategory.map((item) => (
                  <tr key={item.category} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 pl-6 pr-4 font-medium text-slate-900">
                      {CATEGORY_LABELS[item.category]}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {item.batchesCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {item.studentsCount}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(
                          getCategoryFeeRate(item.category, feeSettings),
                          feeSettings.currency,
                        )}
                      </td>
                    )}
                    <td className="py-3.5 pl-4 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate(isAdmin ? 'fees' : 'batches')}
                        className="text-xs font-medium text-court-800 hover:text-court-900 whitespace-nowrap"
                      >
                        {isAdmin ? 'View Fees' : 'View Batches'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Recent Attendance Sessions */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              Recent Attendance Sessions
            </h2>
            <p className="text-sm text-slate-500">Latest recorded sessions across all batches.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-court-800 hover:text-court-900 whitespace-nowrap shrink-0"
          >
            <span>All Attendance &amp; CSV</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {attendanceSessions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-900">No attendance recorded yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Create a batch, add students, and record your first daily roll call.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(batches.length === 0 ? 'batches' : 'attendance')}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-court-800 hover:bg-court-900 rounded-lg transition-colors whitespace-nowrap"
              >
                {batches.length === 0 ? 'Create First Batch' : 'Mark First Session'}
              </button>
            </div>
          ) : (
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
                    <th scope="col" className="py-3 pl-4 pr-6 font-medium text-right whitespace-nowrap">
                      Marked By
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {attendanceSessions.slice(0, 6).map((session) => (
                    <tr key={session.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-6 pr-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatIsoDateDisplay(session.date)}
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
                      <td className="py-3.5 pl-4 pr-6 text-right text-xs text-slate-500 whitespace-nowrap">
                        {session.markedByName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
