import React from 'react';
import { Layers, Check } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function TradePreferencesCard() {
  const { state, updateTradePreferences } = useCopyTrading();
  const { allowedSymbols } = state.tradePreferences;

  const toggleSymbol = (symbol) => {
    updateTradePreferences({
      allowedSymbols: {
        ...allowedSymbols,
        [symbol]: !allowedSymbols[symbol],
      },
    });
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 text-slate-800 space-y-5 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
          <Layers className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-extrabold text-sm text-slate-900">Allowed Assets</h3>
          <p className="text-xs text-slate-500 font-semibold">Select instruments to copy</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(allowedSymbols).map(([symbol, isAllowed]) => (
            <button
              key={symbol}
              onClick={() => toggleSymbol(symbol)}
              className={`p-3 rounded-xl border text-xs font-black flex items-center justify-between transition-all cursor-pointer ${
                isAllowed 
                  ? 'bg-blue-50/80 border-[#000066] text-[#000066]' 
                  : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
              }`}
            >
              <span>{symbol}</span>
              <div className={`w-4 h-4 rounded-md flex items-center justify-center ${isAllowed ? 'bg-[#000066] text-white' : 'bg-slate-200'}`}>
                {isAllowed && <Check className="w-3 h-3 text-[#FFFF99]" />}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}