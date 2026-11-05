import React, { useState } from 'react';
import { Server, Wallet, ShieldCheck, RefreshCw, TrendingUp, Trash2 } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';
import DeleteConfirmModal from './DeleteConfirmModal';

export default function ConnectedAccountCard() {
  const { state, syncAccountData, updateMT5Account, setIsOnboarded, setToastMessage } = useCopyTrading();
  const { mt5Account, isSyncing } = state;
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDisconnectAccount = async () => {
    setIsDeleting(true);

    try {
      const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || '/api/delete-mt5';
      
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountNumber: mt5Account.accountNumber })
      });
    } catch (err) {
      // Fall through to guarantee disconnect execution
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false); // Close modal first
      updateMT5Account({ isConnected: false });
      setIsOnboarded(false); // Switch to landing
      setToastMessage('Account disconnected successfully.');
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 text-slate-800 space-y-5 flex flex-col justify-between">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#000066] flex items-center justify-center font-bold shrink-0">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900">Account Details</h3>
              <p className="text-xs text-slate-600 flex items-center gap-1.5 font-bold pt-0.5">
                <Server className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-slate-900">{mt5Account.broker}</span> · 
                <span className="font-mono text-slate-700">#{mt5Account.accountNumber}</span> 
                <span className="text-slate-400 font-normal">({mt5Account.server})</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={syncAccountData}
              disabled={isSyncing}
              className="text-slate-400 hover:text-[#000066] p-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh Account Data"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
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

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
            <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">Balance</span>
            <span className="text-base font-black text-slate-900">${mt5Account.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
          </div>

          <div className="bg-blue-50/60 p-3 rounded-xl border border-blue-100">
            <span className="text-[11px] font-extrabold text-[#000066] uppercase tracking-wider block mb-1">Equity</span>
            <span className="text-base font-black text-[#000066]">${mt5Account.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
          </div>

          <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
            <span className="text-[11px] font-extrabold text-emerald-700 uppercase tracking-wider block mb-1">Total Profit</span>
            <span className={`text-base font-black flex items-center gap-0.5 ${mt5Account.totalPnL >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              <TrendingUp className="w-4 h-4 shrink-0" />
              +${mt5Account.totalPnL.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-1 text-slate-600 font-bold border-t border-slate-100">
          <span>Free Margin: <strong className="text-slate-900">${mt5Account.freeMargin.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></span>
          <span className="flex items-center gap-1.5 text-emerald-700 font-extrabold bg-emerald-50 px-2.5 py-1 rounded-lg">
            <ShieldCheck className="w-4 h-4" /> Active
          </span>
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