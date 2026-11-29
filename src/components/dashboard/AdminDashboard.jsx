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
  Users,
  Wallet,
  TrendingUp,
  TrendingDown,
  History,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function AdminDashboard() {
  const ctx = useCopyTrading();
  const isAdmin = Boolean(ctx?.isAdmin);
  const adminPrefill = ctx?.state?.adminPrefill || {};
  const exitAdminMode = ctx?.exitAdminMode || (() => {});
  const runAdminAction = ctx?.runAdminAction;

  const [masterAccount, setMasterAccount] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [masterTrades, setMasterTrades] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const didInitialFetch = useRef(false);

  // Date/day filter state for Master trade history
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'week' | 'month' | 'day'
  const [selectedDay, setSelectedDay] = useState(''); // YYYY-MM-DD
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const [masterForm, setMasterForm] = useState({
    accountNumber: adminPrefill.accountNumber || '',
    password: '',
    server: adminPrefill.server || 'Deriv-Demo',
    strategyName: 'MR P FX Master',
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
        setFeedback({ type: 'error', text: res?.message || 'Failed to load admin overview.' });
        return;
      }
      setMasterAccount(res.data?.master || null);
      setAccounts(Array.isArray(res.data?.accounts) ? res.data.accounts : []);
      setMasterTrades(Array.isArray(res.data?.masterTrades) ? res.data.masterTrades : []);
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

  // Auto-refresh live balances & trades every 8 seconds while Admin Dashboard is open
  useEffect(() => {
    if (!isAdmin) return;
    const interval = setInterval(() => {
      loadOverview();
    }, 8000);
    return () => clearInterval(interval);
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
        strategyName: masterForm.strategyName,
      });

      if (!res?.success) {
        setFeedback({ type: 'error', text: res?.message || 'Failed to configure Master account.' });
        return;
      }

      setMasterForm((prev) => ({ ...prev, password: '' }));
      setFeedback({
        type: 'success',
        text: `Master account (${masterForm.accountNumber}) saved. Status: ${res.data?.connectionStatus || 'CONNECTING'}`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save Master account.' });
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
        setFeedback({ type: 'error', text: res?.message || `Failed to remove ${label}.` });
        return;
      }

      setFeedback({ type: 'success', text: `Removed ${label}.` });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || `Failed to remove ${label}.` });
    } finally {
      setBusy(false);
    }
  };

  // Filter Master trades by date / specific day
  const filteredTrades = masterTrades.filter((trade) => {
    if (!trade || !trade.timestamp) return false;
    if (dateFilter === 'all') return true;

    const tradeDate = new Date(trade.timestamp);
    const now = new Date();

    if (dateFilter === 'today') {
      return tradeDate.toDateString() === now.toDateString();
    }
    if (dateFilter === 'week') {
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return tradeDate >= oneWeekAgo;
    }
    if (dateFilter === 'month') {
      return (
        tradeDate.getMonth() === now.getMonth() &&
        tradeDate.getFullYear() === now.getFullYear()
      );
    }
    if (dateFilter === 'day' && selectedDay) {
      const yyyy = tradeDate.getFullYear();
      const mm = String(tradeDate.getMonth() + 1).padStart(2, '0');
      const dd = String(tradeDate.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}` === selectedDay;
    }
    return true;
  });

  const filteredTotalTrades = filteredTrades.length;
  const filteredTotalPnL = filteredTrades.reduce(
    (sum, t) => sum + Number(t.profit || 0),
    0
  );

  const overallTotalTrades = masterTrades.length;
  const overallTotalPnL = masterAccount
    ? Number(masterAccount.totalPnL || filteredTotalPnL)
    : filteredTotalPnL;

  const totalPages = Math.ceil(filteredTrades.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTrades = filteredTrades.slice(startIndex, startIndex + itemsPerPage);

  const subscriberAccounts = accounts.filter((acc) =>
    (acc.copyFactoryRoles || []).includes('SUBSCRIBER')
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Admin Header */}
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
              Manage your Master MT5 account, inspect Master trade performance, and monitor connected subscriber accounts.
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
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#FFFF99] ${loadingOverview ? 'animate-spin' : ''}`}
            />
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

      {/* Master Account Live Details & Metrics Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#000066] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
                Master Account Details
              </h2>
              <p className="text-xs text-slate-500 font-semibold">
                {masterAccount
                  ? `#${masterAccount.login} · ${masterAccount.server}`
                  : 'No Master MT5 account configured yet'}
              </p>
            </div>
          </div>

          {masterAccount && (
            <div className="flex items-center gap-2">
              {masterAccount.status === 'CONNECTED' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-extrabold bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                  <ShieldCheck className="w-4 h-4" /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-extrabold bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
                  <Clock className="w-3.5 h-3.5 animate-pulse" /> {masterAccount.status}
                </span>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleDelete(
                    'delete_account',
                    { accountId: masterAccount.id },
                    `Master account (${masterAccount.login})`
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Master</span>
              </button>
            </div>
          )}
        </div>

        {/* 5 KPI Cards for Master Account */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">
              Balance
            </span>
            <span className="text-sm sm:text-base font-black text-slate-900">
              ${Number(masterAccount?.balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-100">
            <span className="text-[10px] font-extrabold text-[#000066] uppercase tracking-wider block mb-1">
              Equity
            </span>
            <span className="text-sm sm:text-base font-black text-[#000066]">
              ${Number(masterAccount?.equity || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">
              Free Margin
            </span>
            <span className="text-sm sm:text-base font-black text-slate-900">
              ${Number(masterAccount?.freeMargin || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">
              Total Trades
            </span>
            <span className="text-sm sm:text-base font-black text-slate-900">
              {overallTotalTrades}
            </span>
          </div>

          <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-100 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider block mb-1">
              Total PnL
            </span>
            <span
              className={`text-sm sm:text-base font-black flex items-center gap-1 ${
                overallTotalPnL >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {overallTotalPnL >= 0 ? (
                <TrendingUp className="w-4 h-4 shrink-0" />
              ) : (
                <TrendingDown className="w-4 h-4 shrink-0" />
              )}
              <span>
                {overallTotalPnL >= 0 ? '+' : '-'}$
                {Math.abs(overallTotalPnL).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Add / Update Master Account Form */}
      <form
        onSubmit={handleSetupMaster}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Server className="w-4 h-4 text-[#000066]" />
          <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
            {masterAccount ? 'Update Master MT5 Account' : 'Add Master MT5 Account'}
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
              Account Label
            </label>
            <input
              type="text"
              placeholder="e.g. MR P FX Master"
              value={masterForm.strategyName}
              onChange={(e) => setMasterForm({ ...masterForm, strategyName: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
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
              <span>Saving Master Account...</span>
            </>
          ) : (
            <>
              <PlusCircle className="w-4 h-4 text-[#FFFF99]" />
              <span>{masterAccount ? 'Update Master Account' : 'Connect Master Account'}</span>
            </>
          )}
        </button>
      </form>

      {/* Master Trade History with Date / Specific Day Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#000066]" />
            <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
              Master Trade History
            </h2>
            <span className="text-xs font-bold text-slate-500">
              ({filteredTotalTrades} trades ·{' '}
              <span className={filteredTotalPnL >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                {filteredTotalPnL >= 0 ? '+' : '-'}${Math.abs(filteredTotalPnL).toFixed(2)}
              </span>
              )
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold text-slate-600">
              <Calendar className="w-3.5 h-3.5 ml-1 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDateFilter('all');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  dateFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFilter('today');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  dateFilter === 'today'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFilter('week');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  dateFilter === 'week'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'hover:text-slate-900'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFilter('month');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  dateFilter === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'hover:text-slate-900'
                }`}
              >
                This Month
              </button>
            </div>

            <input
              type="date"
              value={selectedDay}
              onChange={(e) => {
                setSelectedDay(e.target.value);
                setDateFilter(e.target.value ? 'day' : 'all');
                setCurrentPage(1);
              }}
              aria-label="Filter by specific day"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer focus:outline-none ${
                dateFilter === 'day'
                  ? 'bg-blue-50 border-[#000066] text-[#000066]'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            />
          </div>
        </div>

        <div className="overflow-x-auto min-h-[160px]">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                <th className="py-2 px-2">Ticket</th>
                <th className="py-2 px-2">Date / Time</th>
                <th className="py-2 px-2">Symbol</th>
                <th className="py-2 px-2">Type</th>
                <th className="py-2 px-2">Lots</th>
                <th className="py-2 px-2">Open Price</th>
                <th className="py-2 px-2 text-right">Profit ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-700">
              {paginatedTrades.length > 0 ? (
                paginatedTrades.map((trade, idx) => (
                  <tr key={`${trade.id}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-2 text-slate-400 font-mono text-[11px]">
                      {trade.ticket}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500 text-[11px]">
                      {new Date(trade.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2 text-slate-900 font-black">{trade.symbol}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${
                          String(trade.type).toUpperCase() === 'BUY'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {String(trade.type).toUpperCase() === 'BUY' ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {String(trade.type).toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono">{Number(trade.lots || 0).toFixed(2)}</td>
                    <td className="py-2.5 px-2 font-mono text-slate-600">
                      {Number(trade.openPrice || 0).toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-black font-mono ${
                        Number(trade.profit || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {Number(trade.profit || 0) >= 0
                        ? `+${Number(trade.profit || 0).toFixed(2)}`
                        : Number(trade.profit || 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-xs text-slate-400 font-medium">
                    No Master trades recorded for the selected period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-semibold text-slate-500">
          <span>
            Showing {paginatedTrades.length} of {filteredTrades.length} trades
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Connected Subscriber Accounts */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#000066]" />
            <h2 className="text-sm font-extrabold text-[#000066] uppercase tracking-wider">
              Connected Subscriber Accounts ({subscriberAccounts.length})
            </h2>
          </div>
        </div>

        {subscriberAccounts.length === 0 ? (
          <p className="text-xs text-slate-500 font-medium">
            No subscriber accounts connected yet.
          </p>
        ) : (
          <div className="space-y-3">
            {subscriberAccounts.map((acc, index) => {
              const id = acc._id || acc.id || `sub-${index}`;
              const isLive = acc.connectionStatus === 'CONNECTED';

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
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          acc.isCopying
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {acc.isCopying ? 'Copying Active' : 'Copying Stopped'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 font-medium flex flex-wrap gap-3">
                      <span>
                        Status:{' '}
                        <strong className={isLive ? 'text-emerald-600' : 'text-amber-600'}>
                          {acc.connectionStatus}
                        </strong>
                      </span>
                      <span>
                        Balance: <strong>${Number(acc.balance || 0).toFixed(2)}</strong>
                      </span>
                      <span>
                        Equity: <strong>${Number(acc.equity || 0).toFixed(2)}</strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleDelete('delete_account', { accountId: id }, `subscriber (${acc.login})`)
                    }
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Disconnect Account</span>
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