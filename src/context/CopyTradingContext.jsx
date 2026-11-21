import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const CopyTradingContext = createContext(null);

const SESSION_KEY = 'mrpfx_active_session';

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
    subscriptionId: null,
  },
  riskSettings: {
    mode: 'equity_percent', // 'equity_percent' | 'fixed_lot'
    riskPerTrade: 1.5,
    fixedLotSize: 0.10,
    maxDailyLoss: 5.0,
    maxOverallLoss: 10.0,
  },
  tradePreferences: {
    tradeDirection: 'both',
    allowedSymbols: {
      XAUUSD: true,
      US30: true,
      USTEC: true,
      BTCUSD: true,
    },
  },
  tradeHistory: [], // Strictly empty on mount; never hydrated from storage
};

export function CopyTradingProvider({ children }) {
  const [state, setState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const hasConnectedAccount = Boolean(
          parsed?.mt5Account?.isConnected || parsed?.mt5Account?.accountNumber
        );

        return {
          ...INITIAL_STATE,
          isOnboarded: hasConnectedAccount,
          isCopying: Boolean(parsed?.isCopying),
          mt5Account: {
            ...INITIAL_STATE.mt5Account,
            ...(parsed?.mt5Account || {}),
            isConnected: hasConnectedAccount,
          },
          riskSettings: {
            ...INITIAL_STATE.riskSettings,
            ...(parsed?.riskSettings || {}),
          },
          tradePreferences: {
            ...INITIAL_STATE.tradePreferences,
            ...(parsed?.tradePreferences || {}),
          },
          tradeHistory: [],
        };
      }
    } catch (e) {
      console.error('Failed to restore session state:', e);
    }
    return INITIAL_STATE;
  });

  const [pendingRiskSettings, setPendingRiskSettings] = useState(state.riskSettings);
  const [isRiskDirty, setIsRiskDirty] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    try {
      if (state.isOnboarded && state.mt5Account.isConnected) {
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            isOnboarded: state.isOnboarded,
            isCopying: state.isCopying,
            mt5Account: state.mt5Account,
            riskSettings: state.riskSettings,
            tradePreferences: state.tradePreferences,
          })
        );
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {
      console.error('Failed to save session state:', e);
    }
  }, [state.isOnboarded, state.isCopying, state.mt5Account, state.riskSettings, state.tradePreferences]);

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
    const connected = details?.isConnected !== undefined ? Boolean(details.isConnected) : true;
    setState((prev) => ({
      ...prev,
      isOnboarded: connected,
      mt5Account: { ...prev.mt5Account, ...details, isConnected: connected },
    }));
  };

  const syncAccountData = useCallback(async (isSilent = false) => {
    if (!state.mt5Account.isConnected || !state.mt5Account.accountNumber) return;

    if (state.mt5Account.accountNumber === '8880011') {
      if (!isSilent) setToastMessage('Account synced successfully.');
      return;
    }

    if (!isSilent) {
      setState((prev) => ({ ...prev, isSyncing: true }));
    }

    try {
      const queryParam = state.mt5Account.metaAccountId
        ? `metaAccountId=${encodeURIComponent(state.mt5Account.metaAccountId)}`
        : `accountNumber=${encodeURIComponent(state.mt5Account.accountNumber)}`;

      const endpoint = `/api/connect-mt5?${queryParam}`;
      const response = await fetch(endpoint);
      const result = await response.json();

      if (response.ok && result.success && result.data) {
        setState((prev) => ({
          ...prev,
          mt5Account: {
            ...prev.mt5Account,
            metaAccountId: result.data.accountId || prev.mt5Account.metaAccountId,
            balance: result.data.balance ?? prev.mt5Account.balance,
            equity: result.data.equity ?? prev.mt5Account.equity,
            margin: result.data.margin ?? prev.mt5Account.margin,
            freeMargin: result.data.freeMargin ?? prev.mt5Account.freeMargin,
            totalPnL: result.data.totalPnL ?? prev.mt5Account.totalPnL,
          },
        }));
        if (!isSilent) setToastMessage('Account synced successfully.');
      }
    } catch (err) {
      console.error('Account sync error:', err);
    } finally {
      if (!isSilent) {
        setState((prev) => ({ ...prev, isSyncing: false }));
      }
    }
  }, [state.mt5Account.isConnected, state.mt5Account.accountNumber, state.mt5Account.metaAccountId]);

  useEffect(() => {
    if (!state.mt5Account?.isConnected || state.mt5Account?.accountNumber === '8880011') return;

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

    if (state.mt5Account.isConnected && state.mt5Account.accountNumber !== '8880011') {
      try {
        await fetch('/api/connect-mt5', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_risk',
            accountNumber: state.mt5Account.accountNumber,
            subscriberSubscriptionId: state.mt5Account.subscriptionId,
            metaAccountId: state.mt5Account.metaAccountId,
            riskSettings: updatedRisk,
            tradePreferences: state.tradePreferences,
          }),
        });
      } catch (e) {
        console.error('Failed to sync updated risk settings:', e);
      }
    }

    setToastMessage('Risk settings updated.');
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
    setToastMessage('Pairs updated.');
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