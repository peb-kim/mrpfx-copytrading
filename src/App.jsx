import React from 'react';
import { CopyTradingProvider, useCopyTrading } from './context/CopyTradingContext';
import Header from './components/shared/Header';
import LandingPage from './components/landing/LandingPage';
import OnboardingModal from './components/onboarding/OnboardingModal';
import SubscriberDashboard from './components/dashboard/SubscriberDashboard';
import AdminDashboard from './components/dashboard/AdminDashboard';
import NotificationToast from './components/shared/NotificationToast';

function MainContent() {
  const { isOnboarded, isAdmin, state, setToastMessage } = useCopyTrading();

  const renderActiveView = () => {
    if (isAdmin) {
      return <AdminDashboard />;
    }
    return !isOnboarded ? <LandingPage /> : <SubscriberDashboard />;
  };

  return (
    <main className="flex-1 w-full bg-white">
      {renderActiveView()}
      <OnboardingModal />
      <NotificationToast
        message={state.toastMessage}
        onClose={() => setToastMessage(null)}
      />
    </main>
  );
}

export default function App() {
  return (
    <CopyTradingProvider>
      <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans w-full relative">
        <Header />
        <MainContent />
      </div>
    </CopyTradingProvider>
  );
}