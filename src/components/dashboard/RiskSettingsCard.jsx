import React from 'react';
import { Sliders } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function RiskSettingsCard() {
  const { pendingRiskSettings, stageRiskSettings } = useCopyTrading();

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 text-slate-800 space-y-5 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
          <Sliders className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-extrabold text-sm text-slate-900">Risk Guardrails</h3>
          <p className="text-xs text-slate-500 font-semibold">Configure allocation & safety limits</p>
        </div>
      </div>

      <div className="space-y-4">
        {/* Risk Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => stageRiskSettings({ mode: 'equity_percent' })}
            className={`py-2 rounded-lg transition-all cursor-pointer ${
              pendingRiskSettings.mode === 'equity_percent' 
                ? 'bg-[#000066] text-white shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Equity % Risk
          </button>
          <button
            onClick={() => stageRiskSettings({ mode: 'fixed_lot' })}
            className={`py-2 rounded-lg transition-all cursor-pointer ${
              pendingRiskSettings.mode === 'fixed_lot' 
                ? 'bg-[#000066] text-white shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fixed Lot
          </button>
        </div>

        {/* Dynamic Inputs */}
        {pendingRiskSettings.mode === 'equity_percent' ? (
          <div>
            <div className="flex justify-between text-xs font-bold text-slate-700 mb-1.5">
              <span>Risk Per Trade</span>
              <span className="text-[#000066] font-extrabold">{pendingRiskSettings.riskPerTrade}%</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="5.0"
              step="0.5"
              value={pendingRiskSettings.riskPerTrade}
              onChange={(e) => stageRiskSettings({ riskPerTrade: parseFloat(e.target.value) })}
              className="w-full accent-[#000066] cursor-pointer h-2"
            />
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1.5">
              Fixed Lot Size
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max="10.0"
              value={pendingRiskSettings.fixedLotSize}
              onChange={(e) => stageRiskSettings({ fixedLotSize: parseFloat(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
            />
          </div>
        )}

        {/* Max Drawdown Limits */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1.5">
              Max Daily Loss %
            </label>
            <input
              type="number"
              value={pendingRiskSettings.maxDailyLoss}
              onChange={(e) => stageRiskSettings({ maxDailyLoss: parseFloat(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1.5">
              Max Overall Loss %
            </label>
            <input
              type="number"
              value={pendingRiskSettings.maxOverallLoss}
              onChange={(e) => stageRiskSettings({ maxOverallLoss: parseFloat(e.target.value) })}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}