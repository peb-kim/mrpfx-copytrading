import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, HelpCircle } from 'lucide-react';

export default function OnboardingModal({ isOpen, onClose, onAccountConnected }) {
  const [formData, setFormData] = useState({
    broker: '',
    server: '',
    accountNumber: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Check if dummy values (like '0', '0000', 'test', 'demo') were entered
    const isDummyInput = 
      Object.values(formData).every((val) => val.trim() === '0') ||
      formData.accountNumber.trim() === '0' ||
      formData.broker.toLowerCase().includes('demo') ||
      formData.broker.toLowerCase().includes('test');

    if (isDummyInput) {
      // Bypasses MetaApi call and directly opens dashboard with clean sample data
      setTimeout(() => {
        const dummyAccount = {
          accountId: 'DEMO-SANDBOX-0000',
          broker: formData.broker === '0' ? 'MR P FX Sandbox Server' : formData.broker,
          server: formData.server === '0' ? 'MRP-MT5-Demo' : formData.server,
          accountNumber: formData.accountNumber,
          balance: 10000.00,
          equity: 10450.50,
          margin: 150.00,
          freeMargin: 10300.50,
          totalPnL: 450.50,
          isDemoSandbox: true,
        };
        onAccountConnected(dummyAccount);
        onClose();
        setLoading(false);
      }, 400);
      return;
    }

    // Normal path for real MetaApi MT5 credentials
    try {
      const response = await fetch('/api/connect-mt5', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to connect trading account.');
      }

      onAccountConnected(result.data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-[#000066] border border-white/10 text-white rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFFF99]/10 text-[#FFFF99] flex items-center justify-center font-bold">
              <ShieldCheck className="w-6 h-6 text-[#FFFF99]" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-wide">Connect MT5 Account</h2>
              <p className="text-xs text-white/60">Automated copy trading connection</p>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-sm flex items-center space-x-2">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-white/70 mb-1">Broker Name</label>
            <input
              type="text"
              name="broker"
              required
              placeholder="e.g. Exness, IC Markets"
              value={formData.broker}
              onChange={handleChange}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFFF99]"
            />
          </div>

          <div>
            <label className="block text-xs text-white/70 mb-1">Trading Server</label>
            <input
              type="text"
              name="server"
              required
              placeholder="e.g. Exness-MT5Real"
              value={formData.server}
              onChange={handleChange}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFFF99]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-white/70 mb-1">Account Login ID</label>
              <input
                type="text"
                name="accountNumber"
                required
                placeholder="e.g. 4821092"
                value={formData.accountNumber}
                onChange={handleChange}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFFF99]"
              />
            </div>

            <div>
              <label className="block text-xs text-white/70 mb-1">Investor Password</label>
              <input
                type="password"
                name="password"
                required
                placeholder="Investor Password"
                value={formData.password}
                onChange={handleChange}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFFF99]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[#FFFF99] text-[#000066] font-bold rounded-xl hover:bg-[#FFFF99]/90 transition-all flex items-center justify-center space-x-2"
          >
            {loading ? (
              <span>Connecting Account...</span>
            ) : (
              <>
                <span>Connect Account</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

      </div>
    </div>
  );
}