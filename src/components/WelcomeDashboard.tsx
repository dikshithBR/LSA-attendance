import { AlertCircle, ArrowLeftRight, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  formatRoleLabel,
  formatShortDate,
  formatTimestamp,
  PRIMARY_ADMIN_EMAIL,
  type UserRole,
} from '../lib/userService';
import { AcademyWorkspace } from './AcademyWorkspace';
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

export function WelcomeDashboard() {
  const {
    firebaseUser,
    userProfile,
    profileLoading,
    authActionLoading,
    authError,
    isStaff,
    clearAuthError,
    switchAccount,
    signOutUser,
  } = useAuth();

  if (!firebaseUser) {
    return null;
  }

  if (profileLoading && !userProfile) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-6">
        <Loader2 className="h-5 w-5 animate-spin text-court-800" aria-hidden="true" />
        <p className="text-sm text-slate-600">Loading your LSA profile...</p>
      </div>
    );
  }

  // Verified Primary Admins, Admins, and Coaches enter the full Academy Workspace
  if (isStaff) {
    return <AcademyWorkspace />;
  }

  // Unassigned Members see the clean "Welcome to LSA" screen until granted Admin or Coach access
  const displayName =
    userProfile?.displayName ||
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'LSA Member';
  const email = userProfile?.email || firebaseUser.email || '';
  const photoURL = userProfile?.photoURL || firebaseUser.photoURL || '';
  const role: UserRole = userProfile?.role ?? 'member';

  const isSwitching = authActionLoading === 'switch';
  const isSigningOut = authActionLoading === 'signout';
  const isActionBusy = authActionLoading !== null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <LsaCrest />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              LSA
            </span>
            <span className="text-slate-300 select-none" aria-hidden="true">
              /
            </span>
            <span className="text-sm text-slate-500 whitespace-nowrap shrink-0">
              Attendance Portal
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void switchAccount()}
              disabled={isActionBusy}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors duration-150 disabled:opacity-55 whitespace-nowrap shrink-0"
            >
              {isSwitching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Switching...</span>
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>Switch Account</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              disabled={isActionBusy}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors duration-150 disabled:opacity-55 whitespace-nowrap shrink-0"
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
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-6 sm:px-8 py-10 space-y-8">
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

        <section
          aria-labelledby="welcome-heading"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-6 sm:px-8 py-7 sm:py-8">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar name={displayName} email={email} photoURL={photoURL} size="lg" />
              <div className="min-w-0">
                <h1
                  id="welcome-heading"
                  className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance"
                >
                  Welcome to LSA
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                  <span className="font-medium text-slate-900">{displayName}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="truncate">{email}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50/40">
            <div className="px-6 sm:px-8 py-4">
              <p className="text-xs font-medium text-slate-500">Account Email</p>
              <p className="mt-1 text-sm font-medium text-slate-900 truncate" title={email}>
                {email}
              </p>
            </div>

            <div className="px-6 sm:px-8 py-4">
              <p className="text-xs font-medium text-slate-500">Access Level</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{formatRoleLabel(role)}</p>
            </div>

            <div className="px-6 sm:px-8 py-4">
              <p className="text-xs font-medium text-slate-500">Session Activity</p>
              <p className="mt-1 font-mono text-xs text-slate-700 tabular-nums">
                {formatTimestamp(userProfile?.lastLoginAt)}
                <span className="text-slate-400">
                  {' '}
                  · Joined {formatShortDate(userProfile?.createdAt)}
                </span>
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="member-access-heading"
          className="bg-white border border-slate-200 rounded-xl px-6 sm:px-8 py-6"
        >
          <h2
            id="member-access-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Pending Staff Role Assignment
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-2xl">
            Your LSA account is registered. Ask the primary academy administrator (
            <span className="font-medium text-slate-900">{PRIMARY_ADMIN_EMAIL}</span>) to assign you{' '}
            <span className="font-medium text-slate-900">Coach</span> or{' '}
            <span className="font-medium text-slate-900">Admin</span> access. Your dashboard will
            unlock automatically as soon as your role is updated.
          </p>
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto px-6 sm:px-8 py-6 border-t border-slate-200/70 text-xs text-slate-500 flex items-center justify-between">
        <span>LSA Badminton Academy</span>
        <span>Attendance Portal</span>
      </footer>
    </div>
  );
}
