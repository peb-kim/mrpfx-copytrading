import React from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function ConfirmSaveModal() {
  const { showConfirmModal, setShowConfirmModal, confirmRiskSettings, cancelRiskChanges, pendingRiskSettings } = useCopyTrading();

  if (!showConfirmModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col">
        
        {/* Header */}
        <div className="bg-[#000066] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FFFF99]" />
            <h3 className="font-extrabold text-sm tracking-wide">Save Risk Settings</h3>
          </div>
          <button
            onClick={() => setShowConfirmModal(false)}
            className="text-slate-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <p className="text-slate-700 text-xs leading-relaxed font-semibold">
            Please confirm your updated trading settings:
          </p>

          <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl space-y-2 text-xs font-bold">
            <div className="flex justify-between border-b border-slate-200 pb-1.5">
              <span className="text-slate-500">Risk Mode:</span>
              <span className="text-slate-900 font-extrabold uppercase">{pendingRiskSettings.mode.replace('_', ' ')}</span>
            </div>
            {pendingRiskSettings.mode === 'equity_percent' ? (
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Risk Per Trade:</span>
                <span className="text-[#000066] font-extrabold">{pendingRiskSettings.riskPerTrade}%</span>
              </div>
            ) : (
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Fixed Lot Size:</span>
                <span className="text-[#000066] font-extrabold">{pendingRiskSettings.fixedLotSize} Lots</span>
              </div>
            )}
            <div className="flex justify-between border-b border-slate-200 pb-1.5">
              <span className="text-slate-500">Max Daily Loss:</span>
              <span className="text-rose-600 font-extrabold">{pendingRiskSettings.maxDailyLoss}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Max Overall Loss:</span>
              <span className="text-rose-600 font-extrabold">{pendingRiskSettings.maxOverallLoss}%</span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={cancelRiskChanges}
              className="w-1/2 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={confirmRiskSettings}
              className="w-1/2 bg-[#000066] hover:bg-blue-900 text-white py-2.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#FFFF99]" />
              <span>Confirm & Save</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}