import React from 'react';
import { Play, Square, Save, AlertCircle } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function ActionToolbar() {
  const { state, toggleCopying, isRiskDirty, setShowConfirmModal } = useCopyTrading();
  const isCopying = state.isCopying;
  const canStartCopying = Boolean(state.mt5Account?.isConnected && state.hasConfirmedRisk);

  const helperText = isCopying
    ? 'Trades are executing on your account.'
    : !state.mt5Account?.isConnected
    ? 'Account is still validating/deploying — copying is locked until connected.'
    : !state.hasConfirmedRisk
    ? 'Review and save your risk settings first to unlock Start Copying.'
    : 'Ready to start copying trades.';

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 w-full">
      <div className="flex items-center gap-3 w-full sm:w-auto">
        <div className="flex items-end gap-0.5 h-4">
          <span className={`w-1 rounded-sm ${isCopying ? 'bg-emerald-500 h-2' : 'bg-slate-300 h-2'}`}></span>
          <span className={`w-1 rounded-sm ${isCopying ? 'bg-emerald-500 h-3' : 'bg-slate-300 h-3'}`}></span>
          <span className={`w-1 rounded-sm ${isCopying ? 'bg-emerald-500 h-4 animate-pulse' : 'bg-slate-300 h-4'}`}></span>
        </div>
        <div>
          <h4 className="font-extrabold text-xs text-slate-900">
            {isCopying ? 'Copying Active' : 'Copying Stopped'}
          </h4>
          <p className="text-[11px] text-slate-500 font-medium">{helperText}</p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
        {isRiskDirty && (
          <div className="hidden lg:flex items-center gap-1.5 text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 text-xs font-bold animate-pulse">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>Unsaved Risk Changes</span>
          </div>
        )}

        <button
          onClick={toggleCopying}
          disabled={!isCopying && !canStartCopying}
          className={`h-9 px-4 rounded-xl font-extrabold text-xs transition-all shadow-sm flex items-center justify-center gap-1.5 shrink-0 ${
            isCopying
              ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
              : canStartCopying
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
          }`}
        >
          {isCopying ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Copying</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current text-[#FFFF99]" />
              <span>Start Copying</span>
            </>
          )}
        </button>

        <button
          onClick={() => setShowConfirmModal(true)}
          disabled={!isRiskDirty && state.hasConfirmedRisk}
          className={`h-9 px-4 rounded-xl font-extrabold text-xs transition-all shadow-sm flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
            isRiskDirty || !state.hasConfirmedRisk
              ? 'bg-[#000066] hover:bg-blue-900 text-white'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
          }`}
        >
          <Save className="w-3.5 h-3.5 text-[#FFFF99]" />
          <span>{state.hasConfirmedRisk ? 'Save Changes' : 'Confirm Risk'}</span>
        </button>
      </div>
    </div>
  );
}