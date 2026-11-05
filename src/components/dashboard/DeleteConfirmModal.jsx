import React from 'react';
import { AlertTriangle, Trash2, X, Loader2 } from 'lucide-react';

export default function DeleteConfirmModal({ isOpen, onClose, onConfirm, isDeleting }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col">
        
        {/* Header */}
        <div className="bg-[#000066] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FFFF99]" />
            <h3 className="font-extrabold text-sm tracking-wide">Disconnect Account</h3>
          </div>
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="text-slate-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body - Clean Plain English */}
        <div className="p-6 space-y-4">
          <p className="text-slate-700 text-xs leading-relaxed font-semibold">
            Are you sure you want to disconnect your account? Copy trading will stop immediately for your account.
          </p>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={onClose}
              disabled={isDeleting}
              className="w-1/2 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={isDeleting}
              className="w-1/2 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-75"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Disconnecting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5 text-[#FFFF99]" />
                  <span>Disconnect</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}