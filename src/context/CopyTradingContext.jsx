import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  getAccountStatus,
  updateAccountSettings,
  disconnectMT5Account,
  adminControlRequest,
} from '../services/metaapi';

const CopyTradingContext = createContext();

const SESSION_STORAGE_KEY = 'mrpfx_active_session';

const INITIAL_RISK_SETTINGS = {
  mode: 'equity_percent',
  riskPerTrade: 1.5,
  fixedLotSize: 0.1,
  maxDailyLoss: 5.0,
  maxOverallLoss: 10.0,
};

const INITIAL_TRADE_PREFERENCES = {
  allowedSymbols: {
    XAUUSD: true,
    US30: true,
    USTEC: true,
    BTCUSD: true,
  },
  tradeDirection: 'both',
};

function readSavedSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.isAdmin && parsed?.adminKey) {
      return {
        isAdmin: true,
        adminKey: parsed.adminKey,
        adminPrefill: parsed.adminPrefill || { accountNumber: '', server: 'Deriv-Demo', broker: 'Deriv' },
        mt5Account: {
          accountId: null,
          broker: '',
          server: '',
          accountNumber: '',
          balance: 0,
          equity: 0,
          margin: 0,
          freeMargin: 0,
          totalPnL: 0,
          isConnected: false,
          isValidating: false,
        },
      };
    }
    if (parsed && parsed.accountId) {
      return {
        isAdmin: false,
        adminKey: null,
        adminPrefill: null,
        mt5Account: {
          accountId: parsed.accountId,
          broker: parsed.broker || '',
          server: parsed.server || '',
          accountNumber: parsed.accountNumber || '',
          balance: Number(parsed.balance || 0),
          equity: Number(parsed.equity || 0),
          margin: Number(parsed.margin || 0),
          freeMargin: Number(parsed.freeMargin || parsed.equity || 0),
          totalPnL: Number(parsed.totalPnL || 0),
          isConnected: Boolean(parsed.isConnected),
          isValidating: Boolean(parsed.isValidating),
        },
      };
    }
  } catch {
    // Ignore storage parse errors
  }
  return null;
}

export function CopyTradingProvider({ children }) {
  const savedSession = readSavedSession();

  const [state, setState] = useState({
    isAdmin: savedSession?.isAdmin || false,
    adminKey: savedSession?.adminKey || null,
    adminPrefill: savedSession?.adminPrefill || null,
    mt5Account: savedSession?.mt5Account || {
      accountId: null,
      broker: '',
      server: '',
      accountNumber: '',
      balance: 0,
      equity: 0,
      margin: 0,
      freeMargin: 0,
      totalPnL: 0,
      isConnected: false,
      isValidating: false,
    },
    isCopying: false,
    riskSettings: INITIAL_RISK_SETTINGS,
    tradePreferences: INITIAL_TRADE_PREFERENCES,
    tradeHistory: [],
    openPositions: [],
    masterOnline: false,
    lastSyncError: null,
    lastSyncedAt: null,
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const stateRef = useRef(state);
  stateRef.current = state;
  const isFetchingRef = useRef(false);

  const persistSession = (nextState) => {
    try {
      if (nextState.isAdmin && nextState.adminKey) {
        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({
            isAdmin: true,
            adminKey: nextState.adminKey,
            adminPrefill: nextState.adminPrefill,
          })
        );
        return;
      }
      const acc = nextState.mt5Account;
      if (acc && acc.accountId) {
        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({
            accountId: acc.accountId,
            broker: acc.broker,
            server: acc.server,
            accountNumber: acc.accountNumber,
            balance: acc.balance,
            equity: acc.equity,
            margin: acc.margin,
            freeMargin: acc.freeMargin,
            totalPnL: acc.totalPnL,
            isConnected: acc.isConnected,
            isValidating: acc.isValidating,
          })
        );
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const accountId = state.mt5Account.accountId;
    if (!accountId || state.isAdmin) return;

    let cancelled = false;

    const pollAccountStatus = async () => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;

      try {
        const result = await getAccountStatus(accountId);
        if (cancelled) return;

        if (result.success && result.data) {
          const d = result.data;
          setState((prev) => {
            const updated = {
              ...prev,
              mt5Account: {
                ...prev.mt5Account,
                balance: d.balance,
                equity: d.equity,
                margin: d.margin,
                freeMargin: d.freeMargin,
                totalPnL: d.totalPnL,
                isConnected: d.isConnected,
                isValidating: d.isValidating,
              },
              isCopying: d.isCopying,
              riskSettings: d.riskSettings || prev.riskSettings,
              tradePreferences: d.tradePreferences || prev.tradePreferences,
              openPositions: d.openPositions || [],
              tradeHistory: d.tradeHistory || [],
              masterOnline: Boolean(d.masterOnline),
              lastSyncError: d.lastError || null,
              lastSyncedAt: d.lastUpdated || new Date().toISOString(),
            };
            persistSession(updated);
            return updated;
          });
        } else if (result.statusCode === 404) {
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          setState((prev) => ({
            ...prev,
            mt5Account: {
              accountId: null,
              broker: '',
              server: '',
              accountNumber: '',
              balance: 0,
              equity: 0,
              margin: 0,
              freeMargin: 0,
              totalPnL: 0,
              isConnected: false,
              isValidating: false,
            },
            isCopying: false,
            openPositions: [],
            tradeHistory: [],
            lastSyncError: null,
          }));
          showToast('Account session removed.', 'info');
        }
      } catch (err) {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            lastSyncError: err.message || 'Status sync error',
          }));
        }
      } finally {
        isFetchingRef.current = false;
      }
    };

    pollAccountStatus();
    const interval = setInterval(pollAccountStatus, 3500);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [state.mt5Account.accountId, state.isAdmin]);

  const updateMT5Account = (accountDetails) => {
    if (accountDetails?.isAdmin) {
      setState((prev) => {
        const next = {
          ...prev,
          isAdmin: true,
          adminKey: accountDetails.adminKey,
          adminPrefill: {
            accountNumber: accountDetails.defaultAccountNumber || '',
            server: accountDetails.defaultServer || 'Deriv-Demo',
            broker: accountDetails.defaultBroker || 'Deriv',
          },
          mt5Account: {
            accountId: null,
            broker: '',
            server: '',
            accountNumber: '',
            balance: 0,
            equity: 0,
            margin: 0,
            freeMargin: 0,
            totalPnL: 0,
            isConnected: false,
            isValidating: false,
          },
        };
        persistSession(next);
        return next;
      });
      showToast('Admin access granted.', 'success');
      return;
    }

    setState((prev) => {
      const next = {
        ...prev,
        isAdmin: false,
        adminKey: null,
        mt5Account: {
          ...prev.mt5Account,
          ...accountDetails,
          isConnected: Boolean(accountDetails.isConnected),
          isValidating: Boolean(accountDetails.isValidating),
        },
        lastSyncError: null,
      };
      persistSession(next);
      return next;
    });

    if (accountDetails.isConnected) {
      showToast(`Connected MT5 Account (${accountDetails.accountNumber})`, 'success');
    } else {
      showToast(`MT5 Account (${accountDetails.accountNumber}) saved. Connecting...`, 'info');
    }
  };

  const runAdminAction = async (payload) => {
    const adminKey = stateRef.current.adminKey;
    if (!adminKey) {
      return { success: false, message: 'Admin session expired.' };
    }
    return adminControlRequest(payload, adminKey);
  };

  const exitAdminMode = () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setState((prev) => ({
      ...prev,
      isAdmin: false,
      adminKey: null,
      adminPrefill: null,
    }));
    showToast('Exited Admin mode.', 'info');
  };

  const disconnectAccount = async () => {
    const accountId = stateRef.current.mt5Account.accountId;

    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setState((prev) => ({
      ...prev,
      isAdmin: false,
      adminKey: null,
      mt5Account: {
        accountId: null,
        broker: '',
        server: '',
        accountNumber: '',
        balance: 0,
        equity: 0,
        margin: 0,
        freeMargin: 0,
        totalPnL: 0,
        isConnected: false,
        isValidating: false,
      },
      isCopying: false,
      openPositions: [],
      tradeHistory: [],
      lastSyncError: null,
    }));

    if (accountId) {
      await disconnectMT5Account(accountId);
    }

    showToast('MT5 Account disconnected.', 'info');
  };

  const toggleCopying = async () => {
    const current = stateRef.current;
    if (!current.mt5Account.accountId) {
      showToast('Please connect your MT5 account first.', 'error');
      return;
    }

    const nextCopyingState = !current.isCopying;
    setState((prev) => ({ ...prev, isCopying: nextCopyingState }));

    const result = await updateAccountSettings(current.mt5Account.accountId, {
      isCopying: nextCopyingState,
    });

    if (!result.success) {
      setState((prev) => ({ ...prev, isCopying: !nextCopyingState }));
      showToast(result.message || 'Failed to update copy state.', 'error');
      return;
    }

    showToast(
      nextCopyingState
        ? 'Copy trading started. Mirroring live master signals.'
        : 'Copy trading stopped.',
      nextCopyingState ? 'success' : 'info'
    );
  };

  const updateRiskSettings = async (newSettings) => {
    const current = stateRef.current;
    const mergedRisk = { ...current.riskSettings, ...newSettings };

    setState((prev) => ({ ...prev, riskSettings: mergedRisk }));

    if (current.mt5Account.accountId) {
      const result = await updateAccountSettings(current.mt5Account.accountId, {
        riskSettings: mergedRisk,
      });

      if (!result.success) {
        showToast(result.message || 'Failed to save risk parameters.', 'error');
        return;
      }
    }

    showToast('Risk management parameters saved.', 'success');
  };

  const updateTradePreferences = async (newPrefs) => {
    const current = stateRef.current;
    const mergedPrefs = {
      ...current.tradePreferences,
      ...newPrefs,
      allowedSymbols: {
        ...current.tradePreferences.allowedSymbols,
        ...(newPrefs.allowedSymbols || {}),
      },
    };

    setState((prev) => ({ ...prev, tradePreferences: mergedPrefs }));

    if (current.mt5Account.accountId) {
      const result = await updateAccountSettings(current.mt5Account.accountId, {
        tradePreferences: mergedPrefs,
      });

      if (!result.success) {
        showToast(result.message || 'Failed to save trade preferences.', 'error');
        return;
      }
    }

    showToast('Trading pair & direction preferences updated.', 'success');
  };

  const openConnectModal = (step = 1) => {
    setModalStep(step);
    setIsModalOpen(true);
  };

  return (
    <CopyTradingContext.Provider
      value={{
        state,
        isAdmin: Boolean(state.isAdmin),
        isModalOpen,
        setIsModalOpen,
        modalStep,
        setModalStep,
        openConnectModal,
        updateMT5Account,
        disconnectAccount,
        runAdminAction,
        exitAdminMode,
        toggleCopying,
        updateRiskSettings,
        updateTradePreferences,
        toast,
        showToast,
      }}
    >
      {children}
    </CopyTradingContext.Provider>
  );
}

export const useCopyTrading = () => useContext(CopyTradingContext);