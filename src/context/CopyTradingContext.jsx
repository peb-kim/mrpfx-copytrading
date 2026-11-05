import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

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
    broker: '',
    server: '',
    accountNumber: '',
    balance: 0.00,
    equity: 0.00,
    margin: 0.00,
    freeMargin: 0.00,
    totalPnL: 0.00,
    metaAccountId: null,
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

  // Sync account data from backend / MetaApi
  const syncAccountData = useCallback(async (isSilent = false) => {
    if (!state.mt5Account.isConnected || !state.mt5Account.accountNumber) return;

    // Developer/Client preview sandbox bypass check
    if (state.mt5Account.accountNumber === '8880011') {
      if (!isSilent) setToastMessage('Account data synchronized successfully.');
      return;
    }

    if (!isSilent) {
      setState((prev) => ({ ...prev, isSyncing: true }));
    }

    try {
      const endpoint = `/api/connect-mt5?accountNumber=${state.mt5Account.accountNumber}`;
      const response = await fetch(endpoint);
      const result = await response.json();

      if (response.ok && result.success && result.data) {
        setState((prev) => ({
          ...prev,
          mt5Account: {
            ...prev.mt5Account,
            balance: result.data.balance ?? prev.mt5Account.balance,
            equity: result.data.equity ?? prev.mt5Account.equity,
            margin: result.data.margin ?? prev.mt5Account.margin,
            freeMargin: result.data.freeMargin ?? prev.mt5Account.freeMargin,
            totalPnL: result.data.totalPnL ?? prev.mt5Account.totalPnL,
          },
        }));
        if (!isSilent) setToastMessage('Account data synchronized successfully.');
      }
    } catch (err) {
      console.error('Account sync error:', err);
    } finally {
      if (!isSilent) {
        setState((prev) => ({ ...prev, isSyncing: false }));
      }
    }
  }, [state.mt5Account.isConnected, state.mt5Account.accountNumber]);

  // Automatic 10-Second Background Polling Loop
  useEffect(() => {
    if (!state.mt5Account?.isConnected || state.mt5Account?.accountNumber === '8880011') return;

    // Trigger silent background poll every 10 seconds
    const intervalId = setInterval(() => {
      syncAccountData(true);
    }, 10000);

    return () => clearInterval(intervalId);
  }, [state.mt5Account?.isConnected, state.mt5Account?.accountNumber, syncAccountData]);

  const stageRiskSettings = (newSettings) => {
    setPendingRiskSettings((prev) => ({ ...prev, ...newSettings }));
    setIsRiskDirty(true);
  };

  const confirmRiskSettings = async () => {
    const updatedRisk = pendingRiskSettings;
    setState((prev) => ({
      ...prev,
      riskSettings: updatedRisk,
    }));
    setIsRiskDirty(false);
    setShowConfirmModal(false);

    // Sync updated risk settings to MetaApi CopyFactory if account is connected
    if (state.mt5Account.isConnected && state.mt5Account.accountNumber !== '8880011') {
      try {
        await fetch('/api/connect-mt5', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_risk',
            accountNumber: state.mt5Account.accountNumber,
            riskSettings: updatedRisk,
            tradePreferences: state.tradePreferences,
          }),
        });
      } catch (e) {
        console.error('Failed to sync updated risk settings:', e);
      }
    }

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