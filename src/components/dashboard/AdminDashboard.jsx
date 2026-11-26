import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  LogOut,
  Server,
  Trash2,
  PlusCircle,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Layers,
  Users,
} from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function AdminDashboard() {
  const ctx = useCopyTrading();
  const isAdmin = Boolean(ctx?.isAdmin);
  const adminPrefill = ctx?.state?.adminPrefill || {};
  const exitAdminMode = ctx?.exitAdminMode || (() => {});
  const runAdminAction = ctx?.runAdminAction;

  const [accounts, setAccounts] = useState([]);
  const [strategies, setStrategies] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const didInitialFetch = useRef(false);

  const [masterForm, setMasterForm] = useState({
    accountNumber: adminPrefill.accountNumber || '',
    password: '',
    server: adminPrefill.server || 'Deriv-Demo',
    strategyId: 'Omre',
    strategyName: 'MR P FX Master Strategy',
  });

  useEffect(() => {
    if (adminPrefill.accountNumber || adminPrefill.server) {
      setMasterForm((prev) => ({
        ...prev,
        accountNumber: prev.accountNumber || adminPrefill.accountNumber || '',
        server: prev.server || adminPrefill.server || 'Deriv-Demo',
      }));
    }
  }, [adminPrefill.accountNumber, adminPrefill.server]);

  const loadOverview = useCallback(async () => {
    if (!isAdmin || typeof runAdminAction !== 'function') return;
    setLoadingOverview(true);
    try {
      const res = await runAdminAction({ action: 'admin_overview' });
      if (!res?.success) {
        setFeedback({ type: 'error', text: res?.message || 'Failed to load MetaApi overview.' });
        return;
      }
      setAccounts(Array.isArray(res.data?.accounts) ? res.data.accounts : []);
      setStrategies(Array.isArray(res.data?.strategies) ? res.data.strategies : []);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Error loading overview.' });
    } finally {
      setLoadingOverview(false);
    }
  }, [isAdmin, runAdminAction]);

  useEffect(() => {
    if (!isAdmin || didInitialFetch.current) return;
    didInitialFetch.current = true;
    loadOverview();
  }, [isAdmin, loadOverview]);

  if (!isAdmin) return null;

  const handleSetupMaster = async (e) => {
    e.preventDefault();
    if (typeof runAdminAction !== 'function') return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await runAdminAction({
        action: 'setup_master',
        accountNumber: masterForm.accountNumber,
        password: masterForm.password,
        server: masterForm.server,
        strategyId: masterForm.strategyId,
        strategyName: masterForm.strategyName,
      });

      if (!res?.success) {
        setFeedback({ type: 'error', text: res?.message || 'Failed to configure Master account.' });
        return;
      }

      setMasterForm((prev) => ({ ...prev, password: '' }));
      setFeedback({
        type: 'success',
        text: `Master (${res.data?.masterAccountId}) & Strategy "${res.data?.strategyId}" configured. Status: ${res.data?.connectionStatus}`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to deploy Master.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (action, payload, label) => {
    if (typeof runAdminAction !== 'function') return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await runAdminAction({ action, ...payload });
      if (!res?.success) {
        setFeedback({ type: 'error', text: res?.message || `Failed to delete ${label}.` });
        return;
      }

      setFeedback({ type: 'success', text: `Deleted ${label}.` });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || `Failed to delete ${label}.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-[#000066] text-white rounded-2xl p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#FFFF99] text-[#000066] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                MR P FX · Admin Control
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-[#FFFF99] text-[#000066] text-[10px] font-black uppercase tracking-wider">
                Owner
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Provision Master provider account, manage CopyFactory strategies, and clean up stale MetaApi resources.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadOverview}
            disabled={busy || loadingOverview}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FFFF99] ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={exitAdminMode}
            className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-100 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit Admin</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2.5 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSetupMaster}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Server className="w-4 h-4 text-[#000066]" />
          <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
            1. Provision Master Account & CopyFactory Strategy
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
              Master MT5 Login ID
            </label>
            <input
              type="text"
              placeholder="e.g. 41311071"
              value={masterForm.accountNumber}
              onChange={(e) => setMasterForm({ ...masterForm, accountNumber: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
              Master MT5 Trading Password
            </label>
            <input
              type="password"
              placeholder="Enter master trading password"
              value={masterForm.password}
              onChange={(e) => setMasterForm({ ...masterForm, password: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
              Broker Server Name
            </label>
            <input
              type="text"
              placeholder="e.g. Deriv-Demo"
              value={masterForm.server}
              onChange={(e) => setMasterForm({ ...masterForm, server: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
              CopyFactory Strategy ID
            </label>
            <input
              type="text"
              placeholder="e.g. Omre"
              value={masterForm.strategyId}
              onChange={(e) => setMasterForm({ ...masterForm, strategyId: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3 rounded-xl bg-[#000066] hover:bg-blue-900 text-white text-xs font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 text-[#FFFF99] animate-spin" />
              <span>Deploying Master & Strategy...</span>
            </>
          ) : (
            <>
              <PlusCircle className="w-4 h-4 text-[#FFFF99]" />
              <span>Deploy Master & Save Strategy</span>
            </>
          )}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#000066]" />
            <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
              2. Provisioned MT5 Accounts ({accounts.length})
            </h2>
          </div>
        </div>

        {accounts.length === 0 ? (
          <p className="text-xs text-slate-500 font-medium">No provisioned accounts found on MetaApi.</p>
        ) : (
          <div className="space-y-3">
            {accounts.map((acc, index) => {
              const id = acc._id || acc.id || `acc-${index}`;
              const roles = Array.isArray(acc.copyFactoryRoles) ? acc.copyFactoryRoles : [];
              const isSubscriber = roles.includes('SUBSCRIBER');
              const isLive =
                acc.state === 'DEPLOYED' &&
                (acc.connectionStatus === 'CONNECTED' || acc.connectionStatus === 'PARTIALLY_CONNECTED');

              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{acc.name}</span>
                      <span className="text-[11px] font-bold text-slate-500">
                        ({acc.login} · {acc.server})
                      </span>
                      {roles.map((role) => (
                        <span
                          key={role}
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            role === 'PROVIDER'
                              ? 'bg-[#000066] text-[#FFFF99]'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium">
                      ID: <span className="font-mono">{id}</span> · Status:{' '}
                      <span
                        className={`font-extrabold ${
                          isLive ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {acc.state} / {acc.connectionStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isSubscriber && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleDelete(
                            'delete_subscriber',
                            { subscriberAccountId: id },
                            `subscriber config (${acc.login})`
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Remove Sub Config
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleDelete('delete_account', { accountId: id }, `account (${acc.login})`)
                      }
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Account</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Layers className="w-4 h-4 text-[#000066]" />
          <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
            3. CopyFactory Strategies ({strategies.length})
          </h2>
        </div>

        {strategies.length === 0 ? (
          <p className="text-xs text-slate-500 font-medium">No CopyFactory strategies configured.</p>
        ) : (
          <div className="space-y-3">
            {strategies.map((st, index) => {
              const stratId = st._id || st.id || `strat-${index}`;
              return (
                <div
                  key={stratId}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900">
                      Strategy ID: <span className="text-[#000066]">{stratId}</span> — {st.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium">
                      Linked Master Account ID: <span className="font-mono">{st.accountId}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleDelete('delete_strategy', { strategyId: stratId }, `strategy "${stratId}"`)
                    }
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Strategy</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}