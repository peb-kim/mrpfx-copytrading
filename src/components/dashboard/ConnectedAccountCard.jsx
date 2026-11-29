import React, { useState } from 'react';
import { Server, Wallet, ShieldCheck, RefreshCw, TrendingUp, Trash2, Clock } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';
import DeleteConfirmModal from './DeleteConfirmModal';

export default function ConnectedAccountCard() {
  const { state, syncAccountData, updateMT5Account, setIsOnboarded, setToastMessage } = useCopyTrading();
  const { mt5Account, isSyncing, isBackgroundSyncing } = state;
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isRefreshing = isSyncing || isBackgroundSyncing;
  const showSkeleton = Boolean(mt5Account?.isValidating) && Number(mt5Account?.balance || 0) === 0;

  const handleDisconnectAccount = async () => {
    setIsDeleting(true);

    try {
      if (mt5Account?.metaAccountId && mt5Account.accountNumber !== '8880011') {
        await fetch('/api/delete-mt5', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: mt5Account.metaAccountId,
            role: 'subscriber',
            accountNumber: mt5Account.accountNumber,
          }),
        });
      }
    } catch (err) {
      console.error('Disconnect request error:', err);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
      updateMT5Account({
        isConnected: false,
        isValidating: false,
        statusMessage: null,
        broker: '',
        server: '',
        accountNumber: '',
        metaAccountId: null,
        subscriptionId: null,
        balance: 0,
        equity: 0,
        margin: 0,
        freeMargin: 0,
        totalPnL: 0,
      });
      setIsOnboarded(false);
      setToastMessage('Account disconnected successfully.');
    }
  };

  const balanceStr = `$${Number(mt5Account?.balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const equityStr = `$${Number(mt5Account?.equity || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const pnlValue = mt5Account?.totalPnL || 0;
  const pnlStr = `${pnlValue >= 0 ? '+' : ''}$${Number(pnlValue).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

  return (
    <>
      <div className="bg-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-200 text-slate-800 space-y-4 flex flex-col justify-between w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#000066] flex items-center justify-center font-bold shrink-0">
              <Wallet className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm text-slate-900">Account Details</h3>
              <p className="text-xs text-slate-600 flex items-center gap-1.5 font-bold pt-0.5 flex-wrap">
                <Server className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-slate-900">{mt5Account?.broker || 'Exness'}</span>
                <span>·</span>
                <span className="font-mono text-slate-700">#{mt5Account?.accountNumber}</span>
                <span className="text-slate-400 font-normal">({mt5Account?.server})</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 self-end sm:self-auto shrink-0">
            <button
              onClick={() => syncAccountData(false)}
              disabled={isSyncing}
              className="text-slate-400 hover:text-[#000066] p-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              title={isBackgroundSyncing ? 'Syncing in background...' : 'Refresh Account Data'}
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  isRefreshing ? 'animate-spin text-blue-600' : ''
                }`}
              />
            </button>

            <button
              onClick={() => setShowDeleteModal(true)}
              className="text-rose-500 hover:text-rose-700 p-2 rounded-xl hover:bg-rose-50 transition-colors cursor-pointer"
              title="Disconnect Account"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showSkeleton ? (
          <div className="grid grid-cols-3 gap-2 animate-pulse">
            <div className="bg-slate-100 h-16 rounded-xl" />
            <div className="bg-slate-100 h-16 rounded-xl" />
            <div className="bg-slate-100 h-16 rounded-xl" />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-100 flex flex-col justify-center">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-0.5">
                Balance
              </span>
              <span className="text-[11px] sm:text-xs md:text-sm font-black text-slate-900 tracking-tight leading-snug">
                {balanceStr}
              </span>
            </div>

            <div className="bg-blue-50/60 p-2.5 sm:p-3 rounded-xl border border-blue-100 flex flex-col justify-center">
              <span className="text-[10px] font-extrabold text-[#000066] uppercase tracking-wider block mb-0.5">
                Equity
              </span>
              <span className="text-[11px] sm:text-xs md:text-sm font-black text-[#000066] tracking-tight leading-snug">
                {equityStr}
              </span>
            </div>

            <div className="bg-emerald-50/60 p-2.5 sm:p-3 rounded-xl border border-emerald-100 flex flex-col justify-center">
              <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider block mb-0.5">
                Total PnL
              </span>
              <span
                className={`text-[11px] sm:text-xs md:text-sm font-black flex items-center gap-0.5 tracking-tight leading-snug ${
                  pnlValue >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{pnlStr}</span>
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between text-xs pt-1 text-slate-600 font-bold border-t border-slate-100 gap-2">
          <span>
            Free Margin:{' '}
            <strong className="text-slate-900">
              ${Number(mt5Account?.freeMargin || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </strong>
          </span>

          {mt5Account?.isConnected ? (
            <span className="flex items-center gap-1.5 text-emerald-700 font-extrabold bg-emerald-50 px-2.5 py-1 rounded-lg shrink-0">
              <ShieldCheck className="w-4 h-4" /> Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-800 font-extrabold bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg shrink-0">
              <Clock className="w-3.5 h-3.5 animate-pulse" /> Validating / Deploying
            </span>
          )}
        </div>
      </div>

      <DeleteConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDisconnectAccount}
        isDeleting={isDeleting}
      />
    </>
  );
}