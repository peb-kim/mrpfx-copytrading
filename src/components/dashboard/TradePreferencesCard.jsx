import React from 'react';
import { Layers, Check, TrendingUp, TrendingDown, ArrowLeftRight } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function TradePreferencesCard() {
  const { state, updateTradePreferences } = useCopyTrading();
  const { allowedSymbols, tradeDirection = 'both' } = state.tradePreferences;

  const toggleSymbol = (symbol) => {
    updateTradePreferences({
      allowedSymbols: {
        ...allowedSymbols,
        [symbol]: !allowedSymbols[symbol],
      },
    });
  };

  const handleDirectionChange = (direction) => {
    updateTradePreferences({
      tradeDirection: direction,
    });
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 text-slate-800 space-y-5 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
          <Layers className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-extrabold text-sm text-slate-900">Trade Preferences & Directions</h3>
          <p className="text-xs text-slate-500 font-semibold">Select permitted execution sides & pairs</p>
        </div>
      </div>

      <div className="space-y-4">
        {/* Trade Direction Selection */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-2">
            Trade Direction
          </label>
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => handleDirectionChange('both')}
              className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 text-center ${
                tradeDirection === 'both'
                  ? 'bg-[#000066] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Both</span>
            </button>
            <button
              type="button"
              onClick={() => handleDirectionChange('buy_only')}
              className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                tradeDirection === 'buy_only'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3 h-3" />
              <span>Buy Only</span>
            </button>
            <button
              type="button"
              onClick={() => handleDirectionChange('sell_only')}
              className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                tradeDirection === 'sell_only'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingDown className="w-3 h-3" />
              <span>Sell Only</span>
            </button>
          </div>
        </div>

        {/* Traded Pairs */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-2">
            Traded Pairs
          </label>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(allowedSymbols).map(([symbol, isAllowed]) => (
              <button
                key={symbol}
                type="button"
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
    </div>
  );
}