import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  pollMT5Metrics,
  updateSubscriberSettings,
  deleteSubscriberAccount,
  adminControlRequest,
} from '../services/metaapi';

const CopyTradingContext = createContext(null);

const SESSION_KEY = 'mrpfx_active_session';
const ADMIN_KEY_STORAGE = 'mrpfx_admin_session_key';

const INITIAL_STATE = {
  isOnboarded: false,
  isAdmin: false,
  isModalOpen: false,
  wizardStep: 1,
  isCopying: false,
  isSyncing: false,
  isBackgroundSyncing: false,
  hasConfirmedRisk: false,
  toastMessage: null,
  adminKey: '',
  adminPrefill: {
    accountNumber: '',
    server: 'Deriv-Demo',
    broker: 'Deriv',
  },
  mt5Account: {
    isConnected: false,
    isValidating: false,
    statusMessage: null,
    broker: '',
    server: '',
    accountNumber: '',
    balance: 0.0,
    equity: 0.0,
    margin: 0.0,
    freeMargin: 0.0,
    totalPnL: 0.0,
    metaAccountId: null,
    subscriptionId: null,
  },
  riskSettings: {
    mode: 'equity_percent', // 'equity_percent' | 'fixed_lot'
    riskPerTrade: 1.5,
    fixedLotSize: 0.1,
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
  tradeHistory: [],
};

export function CopyTradingProvider({ children }) {
  const [state, setState] = useState(() => {
    try {
      const savedAdminKey = sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.isAdmin && savedAdminKey) {
          return {
            ...INITIAL_STATE,
            isAdmin: true,
            adminKey: savedAdminKey,
            adminPrefill: {
              ...INITIAL_STATE.adminPrefill,
              ...(parsed?.adminPrefill || {}),
            },
          };
        }

        const hasAccount = Boolean(
          parsed?.mt5Account?.isConnected ||
            parsed?.mt5Account?.isValidating ||
            parsed?.mt5Account?.accountNumber ||
            parsed?.mt5Account?.metaAccountId
        );

        return {
          ...INITIAL_STATE,
          isOnboarded: hasAccount,
          isAdmin: false,
          adminKey: '',
          isCopying: Boolean(
            parsed?.isCopying && parsed?.mt5Account?.isConnected && parsed?.hasConfirmedRisk
          ),
          hasConfirmedRisk: Boolean(parsed?.hasConfirmedRisk),
          mt5Account: {
            ...INITIAL_STATE.mt5Account,
            ...(parsed?.mt5Account || {}),
            isConnected: Boolean(parsed?.mt5Account?.isConnected),
            isValidating: Boolean(parsed?.mt5Account?.isValidating),
          },
          riskSettings: {
            ...INITIAL_STATE.riskSettings,
            ...(parsed?.riskSettings || {}),
          },
          tradePreferences: {
            ...INITIAL_STATE.tradePreferences,
            ...(parsed?.tradePreferences || {}),
          },
          tradeHistory: Array.isArray(parsed?.tradeHistory) ? parsed.tradeHistory : [],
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
      if (state.isAdmin && state.adminKey) {
        sessionStorage.setItem(ADMIN_KEY_STORAGE, state.adminKey);
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            isAdmin: true,
            adminPrefill: state.adminPrefill,
          })
        );
        return;
      }

      sessionStorage.removeItem(ADMIN_KEY_STORAGE);

      const hasSession =
        state.isOnboarded &&
        Boolean(
          state.mt5Account.isConnected ||
            state.mt5Account.isValidating ||
            state.mt5Account.accountNumber ||
            state.mt5Account.metaAccountId
        );

      if (hasSession) {
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            isOnboarded: state.isOnboarded,
            isAdmin: false,
            isCopying: state.isCopying,
            hasConfirmedRisk: state.hasConfirmedRisk,
            mt5Account: state.mt5Account,
            riskSettings: state.riskSettings,
            tradePreferences: state.tradePreferences,
            tradeHistory: state.tradeHistory,
          })
        );
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {
      console.error('Failed to save session state:', e);
    }
  }, [
    state.isAdmin,
    state.adminKey,
    state.adminPrefill,
    state.isOnboarded,
    state.isCopying,
    state.hasConfirmedRisk,
    state.mt5Account,
    state.riskSettings,
    state.tradePreferences,
    state.tradeHistory,
  ]);

  const setToastMessage = (msg) => setState((prev) => ({ ...prev, toastMessage: msg }));
  const setIsOnboarded = (status) => setState((prev) => ({ ...prev, isOnboarded: status }));
  const setIsModalOpen = (open) => setState((prev) => ({ ...prev, isModalOpen: open }));
  const setWizardStep = (step) => setState((prev) => ({ ...prev, wizardStep: step }));

  const exitAdminMode = () => {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    sessionStorage.removeItem(SESSION_KEY);
    setState({
      ...INITIAL_STATE,
      toastMessage: 'Admin session closed.',
    });
  };

  const disconnectAccount = useCallback(async () => {
    const targetId = state.mt5Account.metaAccountId;
    const accNum = state.mt5Account.accountNumber;
    if (targetId || accNum) {
      setState((prev) => ({ ...prev, isSyncing: true }));
      try {
        await deleteSubscriberAccount({
          accountId: targetId,
          metaAccountId: targetId,
          accountNumber: accNum,
        });
      } catch (e) {
        console.error('Disconnect delete error:', e);
      }
    }
    sessionStorage.removeItem(SESSION_KEY);
    setPendingRiskSettings(INITIAL_STATE.riskSettings);
    setIsRiskDirty(false);
    setState({
      ...INITIAL_STATE,
      toastMessage: 'Account disconnected and removed.',
    });
  }, [state.mt5Account.metaAccountId, state.mt5Account.accountNumber]);

  const runAdminAction = useCallback(
    async (payload) => {
      return adminControlRequest(payload, state.adminKey);
    },
    [state.adminKey]
  );

  const toggleCopying = async () => {
    if (!state.isCopying) {
      if (!state.mt5Account.isConnected) {
        setToastMessage('Account is still validating or disconnected from broker.');
        return;
      }
      if (!state.hasConfirmedRisk) {
        setToastMessage('Please review and save your risk settings before starting copy trading.');
        return;
      }
    }

    const nextState = !state.isCopying;

    if (state.mt5Account.accountNumber !== '8880011' && state.mt5Account.metaAccountId) {
      setState((prev) => ({ ...prev, isSyncing: true }));
      try {
        const res = await updateSubscriberSettings({
          action: nextState ? 'start_copying' : 'stop_copying',
          accountId: state.mt5Account.metaAccountId,
          accountNumber: state.mt5Account.accountNumber,
          isCopying: nextState,
          riskSettings: state.riskSettings,
          tradePreferences: state.tradePreferences,
        });
        if (!res.success) {
          setToastMessage(res.message || 'Unable to update copy trading status.');
          return;
        }
      } catch (err) {
        console.error('Copy toggle error:', err);
        setToastMessage('Network error updating copy trading status.');
        return;
      } finally {
        setState((prev) => ({ ...prev, isSyncing: false }));
      }
    }

    setState((prev) => ({ ...prev, isCopying: nextState }));
    setToastMessage(nextState ? 'Copy trading activated successfully.' : 'Copy trading stopped.');
  };

  const updateMT5Account = (details) => {
    if (details?.isAdmin && details?.adminKey) {
      sessionStorage.setItem(ADMIN_KEY_STORAGE, details.adminKey);
      setState((prev) => ({
        ...prev,
        isAdmin: true,
        isOnboarded: false,
        isModalOpen: false,
        adminKey: details.adminKey,
        adminPrefill: {
          accountNumber: details.defaultAccountNumber || details.accountNumber || '',
          server: details.defaultServer || details.server || 'Deriv-Demo',
          broker: details.defaultBroker || details.broker || 'Deriv',
        },
        toastMessage: 'Admin access granted.',
      }));
      return;
    }

    const hasAccount = Boolean(
      details?.isConnected ||
        details?.isValidating ||
        details?.accountNumber ||
        details?.metaAccountId ||
        details?.accountId
    );
    const nextRisk = details?.riskSettings
      ? { ...INITIAL_STATE.riskSettings, ...details.riskSettings }
      : INITIAL_STATE.riskSettings;
    const nextPrefs = details?.tradePreferences
      ? {
          ...INITIAL_STATE.tradePreferences,
          ...details.tradePreferences,
          allowedSymbols: {
            ...INITIAL_STATE.tradePreferences.allowedSymbols,
            ...(details.tradePreferences.allowedSymbols || {}),
          },
        }
      : INITIAL_STATE.tradePreferences;

    if (details?.riskSettings) {
      setPendingRiskSettings(nextRisk);
      setIsRiskDirty(false);
    }

    setState((prev) => ({
      ...prev,
      isAdmin: false,
      adminKey: '',
      isOnboarded: hasAccount,
      hasConfirmedRisk: details?.riskSettings ? true : prev.hasConfirmedRisk,
      isCopying:
        typeof details?.isCopying === 'boolean'
          ? Boolean(details.isCopying && details?.isConnected)
          : details?.isConnected
          ? prev.isCopying
          : false,
      riskSettings: details?.riskSettings ? nextRisk : prev.riskSettings,
      tradePreferences: details?.tradePreferences ? nextPrefs : prev.tradePreferences,
      tradeHistory: Array.isArray(details?.tradeHistory) ? details.tradeHistory : prev.tradeHistory,
      mt5Account: {
        ...prev.mt5Account,
        ...details,
        metaAccountId: details?.metaAccountId ?? details?.accountId ?? prev.mt5Account.metaAccountId,
        isConnected: Boolean(details?.isConnected),
        isValidating: Boolean(details?.isValidating),
      },
    }));
  };

  const syncAccountData = useCallback(
    async (isSilent = false) => {
      const hasIdentifier = Boolean(
        state.mt5Account.metaAccountId || state.mt5Account.accountNumber
      );
      if (!state.isOnboarded || state.isAdmin || !hasIdentifier) return;

      if (state.mt5Account.accountNumber === '8880011') {
        if (!isSilent) setToastMessage('Account synced successfully.');
        return;
      }

      if (isSilent) {
        setState((prev) => ({ ...prev, isBackgroundSyncing: true }));
      } else {
        setState((prev) => ({ ...prev, isSyncing: true }));
      }

      try {
        const result = await pollMT5Metrics({
          metaAccountId: state.mt5Account.metaAccountId,
          accountNumber: state.mt5Account.accountNumber,
        });

        if (result.success && result.data) {
          const connected = Boolean(result.data.isConnected);
          const validating = Boolean(result.data.isValidating);

          setState((prev) => ({
            ...prev,
            isCopying: connected
              ? typeof result.data.isCopying === 'boolean'
                ? result.data.isCopying
                : prev.isCopying
              : false,
            tradeHistory: Array.isArray(result.data.tradeHistory)
              ? result.data.tradeHistory
              : prev.tradeHistory,
            mt5Account: {
              ...prev.mt5Account,
              metaAccountId: result.data.accountId || prev.mt5Account.metaAccountId,
              isConnected: connected,
              isValidating: validating,
              statusMessage: connected
                ? null
                : result.data.connectionStatus || 'Validating / Deploying on VPS',
              balance: result.data.balance ?? prev.mt5Account.balance,
              equity: result.data.equity ?? prev.mt5Account.equity,
              margin: result.data.margin ?? prev.mt5Account.margin,
              freeMargin: result.data.freeMargin ?? prev.mt5Account.freeMargin,
              totalPnL: result.data.totalPnL ?? prev.mt5Account.totalPnL,
            },
          }));
          if (!isSilent) {
            setToastMessage(
              connected
                ? 'Account synced successfully.'
                : 'Account status refreshed (still validating).'
            );
          }
        }
      } catch (err) {
        console.error('Account sync error:', err);
      } finally {
        setState((prev) => ({
          ...prev,
          isSyncing: false,
          isBackgroundSyncing: false,
        }));
      }
    },
    [state.isOnboarded, state.isAdmin, state.mt5Account.metaAccountId, state.mt5Account.accountNumber]
  );

  useEffect(() => {
    const hasIdentifier = Boolean(
      state.mt5Account?.metaAccountId || state.mt5Account?.accountNumber
    );
    if (
      !state.isOnboarded ||
      state.isAdmin ||
      !hasIdentifier ||
      state.mt5Account?.accountNumber === '8880011'
    ) {
      return;
    }

    const intervalId = setInterval(() => {
      syncAccountData(true);
    }, 10000);

    return () => clearInterval(intervalId);
  }, [
    state.isOnboarded,
    state.isAdmin,
    state.mt5Account?.metaAccountId,
    state.mt5Account?.accountNumber,
    syncAccountData,
  ]);

  const stageRiskSettings = (newSettings) => {
    setPendingRiskSettings((prev) => ({ ...prev, ...newSettings }));
    setIsRiskDirty(true);
  };

  const confirmRiskSettings = async () => {
    const updatedRisk = pendingRiskSettings;
    setState((prev) => ({
      ...prev,
      riskSettings: updatedRisk,
      hasConfirmedRisk: true,
    }));
    setIsRiskDirty(false);
    setShowConfirmModal(false);

    if (state.mt5Account.accountNumber !== '8880011' && state.mt5Account.metaAccountId) {
      try {
        await updateSubscriberSettings({
          action: 'update_risk',
          accountId: state.mt5Account.metaAccountId,
          accountNumber: state.mt5Account.accountNumber,
          riskSettings: updatedRisk,
          tradePreferences: state.tradePreferences,
          isCopying: state.isCopying,
        });
      } catch (e) {
        console.error('Failed to sync updated risk settings:', e);
      }
    }

    setToastMessage('Risk settings saved and confirmed.');
  };

  const cancelRiskChanges = () => {
    setPendingRiskSettings(state.riskSettings);
    setIsRiskDirty(false);
    setShowConfirmModal(false);
  };

  const updateTradePreferences = async (newPrefs) => {
    const mergedPrefs = { ...state.tradePreferences, ...newPrefs };
    setState((prev) => ({
      ...prev,
      tradePreferences: mergedPrefs,
    }));

    if (state.mt5Account.accountNumber !== '8880011' && state.mt5Account.metaAccountId) {
      try {
        await updateSubscriberSettings({
          action: 'update_preferences',
          accountId: state.mt5Account.metaAccountId,
          accountNumber: state.mt5Account.accountNumber,
          riskSettings: state.riskSettings,
          tradePreferences: mergedPrefs,
          isCopying: state.isCopying,
        });
      } catch (e) {
        console.error('Failed to sync updated trade preferences:', e);
      }
    }

    setToastMessage('Pairs updated.');
  };

  return (
    <CopyTradingContext.Provider
      value={{
        state,
        isOnboarded: state.isOnboarded,
        isAdmin: state.isAdmin,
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
        disconnectAccount,
        runAdminAction,
        exitAdminMode,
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
