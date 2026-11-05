import React from 'react';
import ActionToolbar from './ActionToolbar';
import ConnectedAccountCard from './ConnectedAccountCard';
import RiskSettingsCard from './RiskSettingsCard';
import TradePreferencesCard from './TradePreferencesCard';
import TradeHistoryTable from './TradeHistoryTable';
import ConfirmSaveModal from './ConfirmSaveModal';

export default function SubscriberDashboard() {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <ActionToolbar />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <ConnectedAccountCard />
        <RiskSettingsCard />
        <TradePreferencesCard />
      </div>

      <TradeHistoryTable />
      <ConfirmSaveModal />
    </div>
  );
}