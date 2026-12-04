import {
  AlertCircle,
  ArrowLeftRight,
  CalendarCheck2,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../lib/userService';
import { AdminAccessPanel } from './AdminAccessPanel';
import { AttendanceSection } from './AttendanceSection';
import { BatchesSection } from './BatchesSection';
import { FeesSection } from './FeesSection';
import { OverviewSection, type WorkspaceTab } from './OverviewSection';
import { StudentsSection } from './StudentsSection';
import { UserAvatar } from './UserAvatar';

function LsaCrest() {
  return (
    <svg
      className="h-5 w-5 text-court-800 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="12" y1="4" x2="12" y2="20" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="6.5" y1="4" x2="6.5" y2="20" />
      <line x1="17.5" y1="4" x2="17.5" y2="20" />
    </svg>
  );
}

interface NavItem {
  id: WorkspaceTab;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

export function AcademyWorkspace() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    isPrimaryAdmin,
    authActionLoading,
    authError,
    clearAuthError,
    switchAccount,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedAttendanceBatchId, setSelectedAttendanceBatchId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
      { id: 'batches', label: 'Batches', icon: Layers },
      { id: 'students', label: 'Students', icon: Users },
    ];
    if (isAdmin) {
      items.push({ id: 'fees', label: 'Fees', icon: IndianRupee });
    }
    if (isPrimaryAdmin) {
      items.push({ id: 'access', label: 'Access Control', icon: ShieldCheck });
    }
    return items;
  }, [isAdmin, isPrimaryAdmin]);

  // Immediately guard against live role demotion (e.g. Admin -> Coach loses Fees tab)
  useEffect(() => {
    if (!navItems.some((item) => item.id === activeTab)) {
      setActiveTab('overview');
    }
  }, [navItems, activeTab]);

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
  const roleLabel = formatRoleLabel(
    userProfile?.role ?? (isPrimaryAdmin ? 'primary_admin' : isAdmin ? 'admin' : 'coach'),
  );

  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label ?? 'Overview';
  const isSwitching = authActionLoading === 'switch';
  const isSigningOut = authActionLoading === 'signout';
  const isActionBusy = authActionLoading !== null;

  const handleSelectTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleMarkAttendanceForBatch = (batchId: string) => {
    setSelectedAttendanceBatchId(batchId);
    setActiveTab('attendance');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200">
          <LsaCrest />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            LSA
          </span>
        </div>

        <nav aria-label="Academy workspace navigation" className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-court-50 text-court-900'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-court-800' : 'text-slate-400'}`}
                  aria-hidden={true}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar name={displayName} email={email} photoURL={photoURL} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate">{roleLabel}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <LsaCrest />
                <span className="font-display text-base font-bold tracking-tight text-slate-900">
                  LSA
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-court-50 text-court-900'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-court-800' : 'text-slate-400'}`}
                      aria-hidden={true}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar name={displayName} email={email} photoURL={photoURL} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
                  <p className="text-xs text-slate-500 truncate">{roleLabel}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        {/* Top Bar Contract: Breadcrumb left, 2 primary account buttons right */}
        <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-slate-900 whitespace-nowrap shrink-0">
                LSA
              </span>
              <span className="text-slate-300 select-none" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void switchAccount()}
              disabled={isActionBusy}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-55 whitespace-nowrap shrink-0"
            >
              {isSwitching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Switching...</span>
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Switch Account</span>
                  <span className="sm:hidden">Switch</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={isActionBusy}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-55 whitespace-nowrap shrink-0"
            >
              {isSigningOut ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Signing out...</span>
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Sign Out</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
          {authError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{authError}</span>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && <OverviewSection onNavigate={handleSelectTab} />}
          {activeTab === 'attendance' && (
            <AttendanceSection
              initialBatchId={selectedAttendanceBatchId}
              onNavigateToBatches={() => handleSelectTab('batches')}
              onNavigateToStudents={() => handleSelectTab('students')}
            />
          )}
          {activeTab === 'batches' && (
            <BatchesSection onMarkAttendanceForBatch={handleMarkAttendanceForBatch} />
          )}
          {activeTab === 'students' && (
            <StudentsSection onNavigateToBatches={() => handleSelectTab('batches')} />
          )}
          {activeTab === 'fees' && isAdmin && (
            <FeesSection onNavigateToStudents={() => handleSelectTab('students')} />
          )}
          {activeTab === 'access' && isPrimaryAdmin && (
            <AdminAccessPanel currentAdminUid={firebaseUser.uid} />
          )}
        </main>
      </div>
    </div>
  );
}
