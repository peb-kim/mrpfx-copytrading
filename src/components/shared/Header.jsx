import React from 'react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function Header() {
  const { state, isOnboarded, setIsModalOpen, setWizardStep } = useCopyTrading();
  const isCopying = state.mt5Account?.isConnected && state.isCopying;

  const handleOpenAccountModal = () => {
    setWizardStep(2);
    setIsModalOpen(true);
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-[#000066]/95 backdrop-blur-md border-b border-blue-900/40 px-3 sm:px-6 py-2.5 shadow-md">
      <div className="w-full max-w-7xl mx-auto flex items-center justify-between">
        
        {/* Brand & Identity (Visible Always) */}
        <div className="flex items-center gap-2.5">
          <div className="bg-[#17212b] border border-[#242f3d] px-3 py-1.5 rounded-full flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-[#FFFF99] overflow-hidden flex items-center justify-center shrink-0">
              <img 
                src="/logo.png" 
                alt="MR P FX" 
                className="w-full h-full object-cover"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            </div>
            <span className="text-white font-black text-xs tracking-wider">MR P FX</span>
          </div>
        </div>

        {/* Dashboard Controls (ONLY visible when logged in / onboarded) */}
        {isOnboarded && (
          <div className="flex items-center gap-3">
            <div className={`px-3 py-1 rounded-full flex items-center gap-1.5 border shadow-sm ${
              isCopying 
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' 
                : 'bg-slate-500/15 border-slate-500/30 text-slate-300'
            }`}>
              <div className="flex items-end gap-0.5 h-2.5">
                <span className={`w-0.5 rounded-sm ${isCopying ? 'bg-emerald-400 h-1.5' : 'bg-slate-500 h-1.5'}`}></span>
                <span className={`w-0.5 rounded-sm ${isCopying ? 'bg-emerald-400 h-2' : 'bg-slate-500 h-2'}`}></span>
                <span className={`w-0.5 rounded-sm ${isCopying ? 'bg-emerald-400 h-2.5 animate-pulse' : 'bg-slate-500 h-2.5'}`}></span>
              </div>
              <span className="text-[10px] font-black tracking-wider">
                {isCopying ? 'COPYING ACTIVE' : 'COPYING OFF'}
              </span>
            </div>

            <button
              onClick={handleOpenAccountModal}
              className="h-8 px-3 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl text-white text-[11px] font-bold transition-all shrink-0 cursor-pointer"
            >
              {state.mt5Account.isConnected ? `#${state.mt5Account.accountNumber}` : 'Connect MT5'}
            </button>
          </div>
        )}

      </div>
    </header>
  );
}