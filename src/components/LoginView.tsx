import { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import courtImage from '../assets/images/lsa_badminton_court_1796305062049.jpg';
import { useAuth } from '../context/AuthContext';

const COURT_IMAGE_SRC = courtImage;

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function LsaCrest() {
  return (
    <svg
      className="h-6 w-6 text-court-800 shrink-0"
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

export function LoginView() {
  const { signInWithGoogle, authActionLoading, authError, clearAuthError } = useAuth();
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const isSigningIn = authActionLoading === 'signin';

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-12 items-stretch">
      {/* Left column: Authentication workspace */}
      <section className="lg:col-span-6 flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-8 sm:py-10">
        <header className="flex items-center gap-2.5">
          <LsaCrest />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            LSA
          </span>
        </header>

        <div className="my-auto py-14 sm:py-16 w-full max-w-md mx-auto lg:mx-0">
          <p className="text-sm font-medium text-court-800">LSA Badminton Academy</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 text-balance leading-[1.15]">
            Attendance and member access
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Sign in with your Google account to enter the LSA portal. New accounts create an academy
            profile automatically on first sign-in.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">
                <p>{authError}</p>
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

          <div className="mt-8">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="w-full sm:w-auto min-w-[260px] min-h-[48px] inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg bg-court-800 hover:bg-court-900 active:scale-[0.99] text-white text-sm font-medium transition-all duration-150 disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Opening Google Sign-In...</span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center justify-center h-6 w-6 rounded bg-white">
                    <GoogleMark />
                  </span>
                  <span>Continue with Google</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>Google account picker enabled</span>
            <span aria-hidden="true">·</span>
            <span>Automatic member registration</span>
          </div>
        </div>

        <footer className="flex items-center justify-between text-xs text-slate-500 pt-6 border-t border-slate-100">
          <span>LSA Badminton Academy</span>
          <span>Member Portal</span>
        </footer>
      </section>

      {/* Right column: Editorial academy court photography */}
      <aside className="relative hidden lg:block lg:col-span-6 bg-court-900 overflow-hidden">
        {!heroImageFailed ? (
          <img
            src={COURT_IMAGE_SRC}
            alt="Indoor badminton court at LSA Badminton Academy with a feather shuttlecock on the service line"
            referrerPolicy="no-referrer"
            onError={() => setHeroImageFailed(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-court-900 via-court-800 to-slate-900 flex items-center justify-center p-12">
            <div className="text-center text-white/80">
              <LsaCrest />
              <p className="mt-3 font-display text-lg font-medium text-white">
                LSA Badminton Academy
              </p>
            </div>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent pointer-events-none" />

        <div className="absolute bottom-0 inset-x-0 p-12 text-white">
          <p className="font-display text-xl font-semibold tracking-tight text-white">
            LSA Attendance Portal
          </p>
          <p className="mt-2 text-sm text-slate-200 max-w-md leading-relaxed">
            Centralized sign-in and administrator access management for academy coaches and
            registered members.
          </p>
        </div>
      </aside>
    </main>
  );
}
