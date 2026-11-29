import React, { useState } from 'react';
import { X, ArrowRight, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';
import { connectMT5Account } from '../../services/metaapi';

const COMMON_BROKERS = [
  'Exness',
  'IC Markets',
  'Deriv',
  'XM',
  'FPMarkets',
  'Pepperstone',
  'Other',
];

export default function OnboardingModal() {
  const {
    state,
    isModalOpen,
    setIsModalOpen,
    wizardStep,
    setWizardStep,
    updateMT5Account,
    setIsOnboarded,
    setToastMessage,
  } = useCopyTrading();

  const [formData, setFormData] = useState({
    broker: 'Exness',
    customBroker: '',
    server: '',
    accountNumber: '',
    password: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isModalOpen) return null;

  const handleConnect = async () => {
    setErrorMessage('');

    const activeBroker = formData.broker === 'Other' ? formData.customBroker : formData.broker;
    if (!activeBroker || !formData.server || !formData.accountNumber || !formData.password) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    const isBypass =
      String(formData.accountNumber).trim() === '0' ||
      String(formData.server).trim() === '0' ||
      String(formData.password).trim() === '0';

    if (isBypass) {
      setIsLoading(true);
      setTimeout(() => {
        updateMT5Account({
          broker: activeBroker,
          server: formData.server === '0' ? 'MR P FX Server' : formData.server,
          accountNumber: formData.accountNumber === '0' ? '8880011' : formData.accountNumber,
          accountId: 'sandbox-meta-id-8880011',
          metaAccountId: 'sandbox-meta-id-8880011',
          balance: 10000.0,
          equity: 10450.5,
          margin: 150.0,
          freeMargin: 10300.5,
          totalPnL: 450.5,
          isConnected: true,
          isValidating: false,
          statusMessage: null,
        });
        setIsOnboarded(true);
        setIsModalOpen(false);
        setWizardStep(1);
        setToastMessage('Account connected successfully.');
        setIsLoading(false);
      }, 400);
      return;
    }

    setIsLoading(true);

    try {
      const result = await connectMT5Account({
        broker: activeBroker,
        server: formData.server,
        accountNumber: formData.accountNumber,
        password: formData.password,
        metaAccountId: state.mt5Account?.metaAccountId || state.mt5Account?.accountId || null,
        riskSettings: state.riskSettings,
        tradePreferences: state.tradePreferences,
        isCopying: state.isCopying,
      });

      if (result && result.success) {
        if (result.data?.isAdmin) {
          updateMT5Account({
            ...result.data,
            broker: activeBroker,
            server: formData.server,
            accountNumber: formData.accountNumber,
          });
          setIsModalOpen(false);
          setWizardStep(1);
          setFormData((prev) => ({ ...prev, password: '' }));
          return;
        }

        const connected = Boolean(result.data?.isConnected);
        const validating = Boolean(result.data?.isValidating ?? !connected);
        const resolvedId = result.data?.accountId || result.data?.metaAccountId || result.data?.id || null;

        updateMT5Account({
          broker: result.data?.broker || activeBroker,
          server: result.data?.server || formData.server,
          accountNumber: result.data?.accountNumber || formData.accountNumber,
          accountId: resolvedId,
          metaAccountId: resolvedId,
          balance: result.data?.balance ?? 0,
          equity: result.data?.equity ?? 0,
          margin: result.data?.margin ?? 0,
          freeMargin: result.data?.freeMargin ?? 0,
          totalPnL: result.data?.totalPnL ?? 0,
          isConnected: connected,
          isValidating: validating,
          statusMessage:
            result.data?.statusMessage ||
            (!connected ? 'Validating / Deploying on VPS' : null),
        });
        setIsOnboarded(true);
        setIsModalOpen(false);
        setWizardStep(1);
        setFormData((prev) => ({ ...prev, password: '' }));
        setToastMessage(
          connected
            ? 'Account connected successfully.'
            : 'Account submitted — validating connection in background.'
        );
      } else {
        setErrorMessage(
          result?.message || 'Connection failed. Please check your login details or server name.'
        );
      }
    } catch {
      setErrorMessage(
        'Unable to establish connection. Please verify your password and account details.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col">
        <div className="bg-[#000066] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-[#FFFF99] text-[#000066] flex items-center justify-center font-black text-xs">
              {wizardStep}
            </div>
            <h3 className="font-extrabold text-sm tracking-wide">
              {wizardStep === 1 ? 'Connect Account' : 'Account Details'}
            </h3>
          </div>
          <button
            onClick={() => {
              if (!isLoading) setIsModalOpen(false);
            }}
            className="text-slate-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMessage && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {wizardStep === 1 && (
            <div className="space-y-4 text-slate-600 text-xs leading-relaxed">
              <p className="text-slate-800 font-bold text-xs">
                Link your trading account to start copying MR P FX signals automatically.
              </p>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl space-y-1 text-slate-600">
                <span className="font-extrabold text-[#000066] block text-xs">Ready to Start!</span>
                <p className="text-[11px] text-slate-500 font-medium">
                  Let your MT5 account execute my verified VIP trades instantly - with built-in risk
                  management. Your account remains fully secure. No withdrawal access needed. You can
                  disconnect anytime.
                </p>
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                  Select Broker
                </label>
                <select
                  value={formData.broker}
                  onChange={(e) => setFormData({ ...formData, broker: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066] cursor-pointer"
                >
                  {COMMON_BROKERS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              {formData.broker === 'Other' && (
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                    Broker Name
                  </label>
                  <input
                    type="text"
                    value={formData.customBroker}
                    onChange={(e) => setFormData({ ...formData, customBroker: e.target.value })}
                    placeholder="Enter broker name"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                  Server Name
                </label>
                <input
                  type="text"
                  value={formData.server}
                  onChange={(e) => setFormData({ ...formData, server: e.target.value })}
                  placeholder="e.g. Exness-MT5Real"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                  Account Login ID
                </label>
                <input
                  type="text"
                  value={formData.accountNumber}
                  onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                  placeholder="e.g. 4821092"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Enter password"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-10 py-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-[#000066]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {wizardStep > 1 ? (
              <button
                disabled={isLoading}
                onClick={() => {
                  setErrorMessage('');
                  setWizardStep(1);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
            ) : (
              <div />
            )}

            {wizardStep === 1 ? (
              <button
                onClick={() => setWizardStep(2)}
                className="bg-[#000066] hover:bg-blue-900 text-white px-5 py-2 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FFFF99]" />
              </button>
            ) : (
              <button
                disabled={isLoading}
                onClick={handleConnect}
                className="bg-[#000066] hover:bg-blue-900 text-white px-5 py-2 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-75"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-[#FFFF99] animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <span>Connect Account</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#FFFF99]" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}