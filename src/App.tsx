import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { WelcomeDashboard } from './components/WelcomeDashboard';
import { AcademyDataProvider } from './context/AcademyDataContext';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppShell() {
  const { authReady, firebaseUser } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-6">
        <Loader2 className="h-5 w-5 animate-spin text-court-800" aria-hidden="true" />
        <p className="text-sm text-slate-600">Loading LSA...</p>
      </div>
    );
  }

  return firebaseUser ? <WelcomeDashboard /> : <LoginView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AcademyDataProvider>
          <AppShell />
        </AcademyDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
