import React from 'react';
import { Shield, ArrowRight, Zap, CheckCircle2 } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function LandingPage() {
  const { setIsModalOpen, setWizardStep } = useCopyTrading();

  const handleStartOnboarding = () => {
    setWizardStep(1);
    setIsModalOpen(true);
  };

  return (
    <div className="w-full bg-white text-slate-900 min-h-[calc(100vh-57px)] flex flex-col justify-between">
      
      {/* Hero Container */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-20 flex flex-col items-center text-center space-y-6">
        
        {/* Core Headline */}
        <h1 className="text-4xl sm:text-6xl font-black text-slate-900 max-w-3xl tracking-tight leading-tight">
          Automate Your Trading with <span className="text-[#000066]">MR P FX Signals</span>
        </h1>

        {/* Value Proposition */}
        <p className="text-slate-600 text-sm sm:text-base max-w-xl leading-relaxed font-medium">
          Connect your account seamlessly to mirror master market executions in real-time with full risk autonomy and instant sync.
        </p>

        {/* Primary Call to Action */}
        <div className="pt-2">
          <button
            onClick={handleStartOnboarding}
            className="h-12 px-8 bg-[#000066] hover:bg-blue-900 text-white font-extrabold text-sm rounded-2xl shadow-xl flex items-center gap-2.5 transition-all cursor-pointer hover:scale-105"
          >
            <span>Get Started</span>
            <ArrowRight className="w-4 h-4 text-[#FFFF99]" />
          </button>
        </div>

        {/* Benefit Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-8 w-full max-w-4xl text-left">
          <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-[#000066] font-extrabold text-xs">
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600" />
              <span>Instant Synchronisation</span>
            </div>
            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              Trades are mirrored immediately upon master execution to minimize slippage.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-[#000066] font-extrabold text-xs">
              <Shield className="w-4.5 h-4.5 text-blue-600" />
              <span>Full Risk Protection</span>
            </div>
            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              Maintain total control over your equity percentages and overall daily limits.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-[#000066] font-extrabold text-xs">
              <Zap className="w-4.5 h-4.5 text-amber-500" />
              <span>Automated Setup</span>
            </div>
            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              Simple guided linking process gets your dashboard active in under two minutes.
            </p>
          </div>
        </div>

      </div>

      {/* Footer */}
      <footer className="w-full border-t border-slate-100 py-6 text-center text-xs font-semibold text-slate-400">
        © {new Date().getFullYear()} MR P FX. All rights reserved.
      </footer>
    </div>
  );
}