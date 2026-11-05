import React, { createContext, useContext, useState } from 'react';

const CopyTradingContext = createContext(null);

const INITIAL_STATE = {
  isOnboarded: false,
  isModalOpen: false,
  wizardStep: 1,
  isCopying: false,
  isSyncing: false,
  toastMessage: null,
  mt5Account: {
    isConnected: false,
    broker: 'Exness',
    server: 'Exness-MT5Real',
    accountNumber: '4821092',
    balance: 10500.00,
    equity: 10845.50,
    margin: 420.00,
    freeMargin: 10425.50,
    totalPnL: 345.50,
  },
  riskSettings: {
    mode: 'equity_percent', // 'equity_percent' | 'fixed_lot'
    riskPerTrade: 1.5,
    fixedLotSize: 0.10,
    maxDailyLoss: 5.0,
    maxOverallLoss: 10.0,
  },
  tradePreferences: {
    allowedSymbols: {
      XAUUSD: true,
      US30: true,
      USTEC: true,
      BTCUSD: true,
    },
  },
  tradeHistory: [
    { id: 'TRD-9081', symbol: 'XAUUSD', type: 'BUY', lots: 0.50, openPrice: 2650.10, closePrice: 2662.40, profit: 615.00, status: 'CLOSED', timestamp: '2026-11-04 14:32' },
    { id: 'TRD-9082', symbol: 'US30', type: 'SELL', lots: 0.20, openPrice: 42100.00, closePrice: 41950.00, profit: 300.00, status: 'CLOSED', timestamp: '2026-11-04 16:10' },
    { id: 'TRD-9083', symbol: 'USTEC', type: 'BUY', lots: 0.10, openPrice: 20150.00, closePrice: 20110.00, profit: -40.00, status: 'CLOSED', timestamp: '2026-11-05 09:15' },
    { id: 'TRD-9084', symbol: 'BTCUSD', type: 'BUY', lots: 0.05, openPrice: 71200.00, currentPrice: 72450.00, profit: 62.50, status: 'OPEN', timestamp: '2026-11-05 09:40' },
  ],
};

export function CopyTradingProvider({ children }) {
  const [state, setState] = useState(INITIAL_STATE);
  const [pendingRiskSettings, setPendingRiskSettings] = useState(INITIAL_STATE.riskSettings);
  const [isRiskDirty, setIsRiskDirty] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const setToastMessage = (msg) => setState((prev) => ({ ...prev, toastMessage: msg }));
  const setIsOnboarded = (status) => setState((prev) => ({ ...prev, isOnboarded: status }));
  const setIsModalOpen = (open) => setState((prev) => ({ ...prev, isModalOpen: open }));
  const setWizardStep = (step) => setState((prev) => ({ ...prev, wizardStep: step }));
  
  const toggleCopying = () => {
    const nextState = !state.isCopying;
    setState((prev) => ({ ...prev, isCopying: nextState }));
    setToastMessage(nextState ? 'Copy trading activated successfully.' : 'Copy trading stopped.');
  };

  const updateMT5Account = (details) => {
    setState((prev) => ({
      ...prev,
      mt5Account: { ...prev.mt5Account, ...details, isConnected: true },
    }));
  };

  const syncAccountData = async () => {
    setState((prev) => ({ ...prev, isSyncing: true }));
    await new Promise((resolve) => setTimeout(resolve, 800));
    setState((prev) => ({ ...prev, isSyncing: false }));
    setToastMessage('Account data synchronized successfully.');
  };

  const stageRiskSettings = (newSettings) => {
    setPendingRiskSettings((prev) => ({ ...prev, ...newSettings }));
    setIsRiskDirty(true);
  };

  const confirmRiskSettings = () => {
    setState((prev) => ({
      ...prev,
      riskSettings: pendingRiskSettings,
    }));
    setIsRiskDirty(false);
    setShowConfirmModal(false);
    setToastMessage('Risk guardrails updated and saved.');
  };

  const cancelRiskChanges = () => {
    setPendingRiskSettings(state.riskSettings);
    setIsRiskDirty(false);
    setShowConfirmModal(false);
  };

  const updateTradePreferences = (newPrefs) => {
    setState((prev) => ({
      ...prev,
      tradePreferences: { ...prev.tradePreferences, ...newPrefs },
    }));
    setToastMessage('Allowed asset preferences updated.');
  };

  return (
    <CopyTradingContext.Provider
      value={{
        state,
        isOnboarded: state.isOnboarded,
        isModalOpen: state.isModalOpen,
        wizardStep: state.wizardStep,
        pendingRiskSettings,
        isRiskDirty,
        showConfirmModal,
        setShowConfirmModal,
        setToastMessage,
        setIsOnboarded,
        setIsModalOpen,
        setWizardStep,
        toggleCopying,
        syncAccountData,
        updateMT5Account,
        stageRiskSettings,
        confirmRiskSettings,
        cancelRiskChanges,
        updateTradePreferences,
      }}
    >
      {children}
    </CopyTradingContext.Provider>
  );
}

export function useCopyTrading() {
  const context = useContext(CopyTradingContext);
  if (!context) throw new Error('useCopyTrading must be used within a CopyTradingProvider');
  return context;
}