import React, { useState, useEffect } from 'react';
import {
  X,
  Server,
  ShieldCheck,
  Key,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Info,
  Building2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';
import { connectMT5Account } from '../../services/metaapi';

const BROKERS = [
  { id: 'Deriv', name: 'Deriv', desc: 'Synthetics, Forex & Indices', defaultServer: 'Deriv-Demo' },
  { id: 'Exness', name: 'Exness', desc: 'Ultra-low spreads & instant execution', defaultServer: 'Exness-MT5Real' },
  { id: 'FBS', name: 'FBS', desc: 'High leverage & flexible lot sizing', defaultServer: 'FBS-Real' },
];

export default function OnboardingModal() {
  const {
    state,
    isModalOpen,
    setIsModalOpen,
    modalStep,
    setModalStep,
    updateMT5Account,
    updateRiskSettings,
  } = useCopyTrading();

  const [wizardStep, setWizardStep] = useState(1);
  const [selectedBroker, setSelectedBroker] = useState('Deriv');
  const [customBrokerName, setCustomBrokerName] = useState('');
  const [isOtherBroker, setIsOtherBroker] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    server: state.mt5Account.server || 'Deriv-Demo',
    accountNumber: state.mt5Account.accountNumber || '',
    password: '',
  });

  const [riskData, setRiskData] = useState({
    mode: state.riskSettings.mode || 'equity_percent',
    riskPerTrade: state.riskSettings.riskPerTrade || 1.5,
    fixedLotSize: state.riskSettings.fixedLotSize || 0.1,
    maxDailyLoss: state.riskSettings.maxDailyLoss || 5.0,
    maxOverallLoss: state.riskSettings.maxOverallLoss || 10.0,
  });

  useEffect(() => {
    if (isModalOpen) {
      setWizardStep(modalStep || 1);
      setConnectError('');
      setShowPassword(false);
      setFormData({
        server: state.mt5Account.server || 'Deriv-Demo',
        accountNumber: state.mt5Account.accountNumber || '',
        password: '',
      });
      setRiskData({
        mode: state.riskSettings.mode || 'equity_percent',
        riskPerTrade: state.riskSettings.riskPerTrade || 1.5,
        fixedLotSize: state.riskSettings.fixedLotSize || 0.1,
        maxDailyLoss: state.riskSettings.maxDailyLoss || 5.0,
        maxOverallLoss: state.riskSettings.maxOverallLoss || 10.0,
      });
    }
  }, [isModalOpen, modalStep, state.mt5Account, state.riskSettings]);

  if (!isModalOpen) return null;

  const activeBroker = isOtherBroker ? customBrokerName.trim() || 'Custom Broker' : selectedBroker;

  const handleBrokerSelect = (broker) => {
    setIsOtherBroker(false);
    setSelectedBroker(broker.id);
    setFormData((prev) => ({ ...prev, server: broker.defaultServer }));
  };

  const handleOtherBrokerClick = () => {
    setIsOtherBroker(true);
    setFormData((prev) => ({ ...prev, server: '' }));
  };

  const handleNextToCredentials = () => {
    setConnectError('');
    if (isOtherBroker && !customBrokerName.trim()) {
      setConnectError('Please enter your broker name.');
      return;
    }
    setWizardStep(2);
  };

  const handleConnectSubmit = async (e) => {
    e.preventDefault();
    setConnectError('');

    if (!formData.server.trim() || !formData.accountNumber.trim() || !formData.password) {
      setConnectError('Please fill in Server Name, Account Login ID, and Trading Password.');
      return;
    }

    setIsConnecting(true);

    try {
      const result = await connectMT5Account({
        broker: activeBroker,
        server: formData.server.trim(),
        accountNumber: formData.accountNumber.trim(),
        password: formData.password,
        riskSettings: riskData,
        tradePreferences: state.tradePreferences,
        isCopying: state.isCopying,
      });

      if (!result.success) {
        setConnectError(result.message || 'Unable to verify MT5 account credentials.');
        setIsConnecting(false);
        return;
      }

      if (result.data?.isAdmin) {
        updateMT5Account({
          ...result.data,
          broker: activeBroker,
          server: formData.server.trim(),
          accountNumber: formData.accountNumber.trim(),
        });
        setIsModalOpen(false);
        setWizardStep(1);
        setFormData((prev) => ({ ...prev, password: '' }));
        return;
      }

      updateMT5Account({
        accountId: result.data.accountId,
        broker: result.data.broker || activeBroker,
        server: result.data.server || formData.server.trim(),
        accountNumber: result.data.accountNumber || formData.accountNumber.trim(),
        balance: result.data.balance ?? 0,
        equity: result.data.equity ?? 0,
        margin: result.data.margin ?? 0,
        freeMargin: result.data.freeMargin ?? result.data.equity ?? 0,
        totalPnL: result.data.totalPnL ?? 0,
        isConnected: Boolean(result.data.isConnected),
        isValidating: Boolean(result.data.isValidating),
      });

      setWizardStep(3);
    } catch (err) {
      setConnectError(err.message || 'Unexpected error connecting to MT5 server.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleFinish = async () => {
    await updateRiskSettings(riskData);
    setIsModalOpen(false);
    setWizardStep(1);
    setFormData((prev) => ({ ...prev, password: '' }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl w-full max-w-lg border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#000066] text-[#FFFF99] flex items-center justify-center font-bold text-sm">
              MT5
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#000066]">
                {wizardStep === 1 && 'Step 1: Choose Your Broker'}
                {wizardStep === 2 && `Step 2: Connect ${activeBroker} MT5`}
                {wizardStep === 3 && 'Step 3: Risk & Allocation Rules'}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Encrypted MT5 bridge setup
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex border-b border-slate-100 bg-white px-6 py-2.5 gap-2">
          {[1, 2, 3].map((step) => (
            <div key={step} className="flex-1 flex items-center gap-1.5">
              <div
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  wizardStep >= step ? 'bg-[#000066]' : 'bg-slate-200'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Step 1: Broker Selection */}
        {wizardStep === 1 && (
          <div className="p-6 space-y-5">
            <div>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Select your MT5 broker below to pre-configure server routing, or select{' '}
                <strong className="text-slate-800">Other Broker</strong> to enter any MetaTrader 5 broker server manually.
              </p>
            </div>

            <div className="space-y-2.5">
              {BROKERS.map((broker) => {
                const isSelected = !isOtherBroker && selectedBroker === broker.id;
                return (
                  <button
                    key={broker.id}
                    type="button"
                    onClick={() => handleBrokerSelect(broker)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 border-[#000066] ring-1 ring-[#000066]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm ${
                          isSelected
                            ? 'bg-[#000066] text-[#FFFF99]'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {broker.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">{broker.name}</div>
                        <div className="text-[11px] text-slate-500 font-medium">{broker.desc}</div>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                        isSelected ? 'border-[#000066] bg-[#000066]' : 'border-slate-300'
                      }`}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-[#FFFF99]" />}
                    </div>
                  </button>
                );
              })}

              {/* Other Broker Option */}
              <div
                onClick={handleOtherBrokerClick}
                className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  isOtherBroker
                    ? 'bg-blue-50/70 border-[#000066] ring-1 ring-[#000066]'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isOtherBroker
                          ? 'bg-[#000066] text-[#FFFF99]'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">Other Broker</div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        IC Markets, Pepperstone, HFM, FTMO, or any MT5 broker
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      isOtherBroker ? 'border-[#000066] bg-[#000066]' : 'border-slate-300'
                    }`}
                  >
                    {isOtherBroker && <div className="w-2 h-2 rounded-full bg-[#FFFF99]" />}
                  </div>
                </div>

                {isOtherBroker && (
                  <div className="mt-3 pt-3 border-t border-blue-200/60" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Enter Broker Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. IC Markets, Pepperstone, FTMO..."
                      value={customBrokerName}
                      onChange={(e) => setCustomBrokerName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                      autoFocus
                    />
                  </div>
                )}
              </div>
            </div>

            {connectError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{connectError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleNextToCredentials}
              className="w-full py-3 rounded-xl bg-[#000066] hover:bg-blue-900 text-white text-sm font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <span>Next: Enter MT5 Credentials</span>
              <ChevronRight className="w-4 h-4 text-[#FFFF99]" />
            </button>
          </div>
        )}

        {/* Step 2: Account Credentials */}
        {wizardStep === 2 && (
          <form onSubmit={handleConnectSubmit} className="p-6 space-y-4">
            <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Selected Broker:</span>
                <span className="text-xs font-extrabold text-[#000066]">{activeBroker}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConnectError('');
                  setWizardStep(1);
                }}
                className="text-[11px] font-bold text-[#000066] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Change
              </button>
            </div>

            {connectError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{connectError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#000066]" /> Server Name
              </label>
              <input
                type="text"
                placeholder="e.g. Deriv-Demo, Exness-MT5Real, FBS-Real"
                value={formData.server}
                onChange={(e) => setFormData({ ...formData, server: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Exact server name shown in your MetaTrader 5 login window.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Account Login ID
              </label>
              <input
                type="text"
                placeholder="e.g. 41311071"
                value={formData.accountNumber}
                onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-[#000066]" /> Trading Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter main MT5 trading password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-4 pr-10 py-2.5 text-sm text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <Info className="w-3 h-3 text-slate-400 shrink-0" /> Main password required to execute copied trades (Investor password is read-only).
              </p>
            </div>

            <div className="pt-2 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConnectError('');
                  setWizardStep(1);
                }}
                disabled={isConnecting}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isConnecting}
                className="flex-1 py-3 rounded-xl bg-[#000066] hover:bg-blue-900 text-white text-sm font-bold tracking-wide flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-70"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="w-4 h-4 text-[#FFFF99] animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <span>Connect Account</span>
                    <ChevronRight className="w-4 h-4 text-[#FFFF99]" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Risk & Lot Allocation Setup */}
        {wizardStep === 3 && (
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {activeBroker} #{formData.accountNumber} saved ({state.mt5Account.isConnected ? 'Connected' : 'Ready for VPS sync'})
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                Position Sizing Mode
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRiskData({ ...riskData, mode: 'equity_percent' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    riskData.mode === 'equity_percent'
                      ? 'bg-blue-50/70 border-[#000066] ring-1 ring-[#000066]'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="text-xs font-extrabold text-[#000066]">Equity Percentage</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Proportional to balance</div>
                </button>

                <button
                  type="button"
                  onClick={() => setRiskData({ ...riskData, mode: 'fixed_lot' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    riskData.mode === 'fixed_lot'
                      ? 'bg-blue-50/70 border-[#000066] ring-1 ring-[#000066]'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="text-xs font-extrabold text-[#000066]">Fixed Lot Size</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Constant volume per trade</div>
                </button>
              </div>
            </div>

            {riskData.mode === 'equity_percent' ? (
              <div>
                <div className="flex justify-between text-xs font-bold mb-1.5">
                  <span className="text-slate-700">Risk Allocation per Trade</span>
                  <span className="text-[#000066]">{riskData.riskPerTrade}% of Equity</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.5"
                  value={riskData.riskPerTrade}
                  onChange={(e) => setRiskData({ ...riskData, riskPerTrade: parseFloat(e.target.value) })}
                  className="w-full accent-[#000066] cursor-pointer"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Fixed Lot Size (Lots)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="50"
                  value={riskData.fixedLotSize}
                  onChange={(e) => setRiskData({ ...riskData, fixedLotSize: parseFloat(e.target.value) || 0.01 })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:border-[#000066]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Max Daily Drawdown (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="50"
                  value={riskData.maxDailyLoss}
                  onChange={(e) => setRiskData({ ...riskData, maxDailyLoss: parseFloat(e.target.value) || 5 })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Max Overall Loss (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="2"
                  max="80"
                  value={riskData.maxOverallLoss}
                  onChange={(e) => setRiskData({ ...riskData, maxOverallLoss: parseFloat(e.target.value) || 10 })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinish}
              className="w-full py-3 rounded-xl bg-[#000066] hover:bg-blue-900 text-white text-sm font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#FFFF99]" />
              <span>Save & Open Dashboard</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}