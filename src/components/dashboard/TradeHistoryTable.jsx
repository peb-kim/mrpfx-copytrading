import React, { useState } from 'react';
import { History, TrendingUp, TrendingDown, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

function formatPrice(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return '0.00';
  if (Math.abs(num) >= 100) return num.toFixed(2);
  return num.toFixed(5);
}

function normalizeTradeState(trade) {
  const action = String(trade?.action || '').trim().toUpperCase();
  if (action === 'CLOSE' || action === 'CLOSED') {
    return 'CLOSED';
  }
  if (action === 'OPEN' || action === 'MODIFY') {
    return 'RUNNING';
  }

  const explicitStatus = String(trade?.status || '').trim().toUpperCase();
  if (explicitStatus === 'CLOSED' || trade?.closed_at || trade?.close_time) {
    return 'CLOSED';
  }
  if (explicitStatus === 'RUNNING' || explicitStatus === 'OPEN') {
    return 'RUNNING';
  }

  return 'CLOSED';
}

export default function TradeHistoryTable() {
  const { state } = useCopyTrading();
  const rawHistory = Array.isArray(state.tradeHistory) ? state.tradeHistory : [];

  const tradeHistory = (() => {
    const ordered = [...rawHistory]
      .filter(Boolean)
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        const ta = Date.parse(a.item?.timestamp || a.item?.created_at || '') || 0;
        const tb = Date.parse(b.item?.timestamp || b.item?.created_at || '') || 0;
        if (ta !== tb) return ta - tb;
        return a.index - b.index;
      })
      .map(({ item }) => item);

    const byKey = new Map();
    for (const item of ordered) {
      const key = item.master_ticket ?? item.ticket ?? item.id;
      const resolvedState = normalizeTradeState(item);
      const enriched = {
        ...item,
        profit: resolvedState === 'CLOSED'
          ? Number(item.profit ?? 0)
          : Number(item.profit ?? 0),
        _resolvedState: resolvedState,
      };

      if (key === null || key === undefined || key === '') {
        byKey.set(Symbol(), enriched);
        continue;
      }

      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, enriched);
      } else if (existing._resolvedState === 'CLOSED' && resolvedState === 'RUNNING') {
        // Already closed in a later event; do not revert back to RUNNING
      } else {
        byKey.set(key, {
          ...existing,
          ...enriched,
          openPrice: Number(enriched.openPrice ?? enriched.open_price) || existing.openPrice,
          _resolvedState: resolvedState,
        });
      }
    }
    return Array.from(byKey.values());
  })();

  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'week' | 'month'
  const [positionFilter, setPositionFilter] = useState('all'); // 'all' | 'RUNNING' | 'CLOSED'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const filteredTrades = tradeHistory.filter((trade) => {
    if (!trade) return false;

    const resolvedState = trade._resolvedState || normalizeTradeState(trade);
    if (positionFilter !== 'all' && resolvedState !== positionFilter) {
      return false;
    }

    if (dateFilter === 'all') return true;

    const rawTs = trade.timestamp || trade.created_at;
    if (!rawTs) return false;

    const tradeDate = new Date(rawTs);
    if (Number.isNaN(tradeDate.getTime())) return false;

    const now = new Date();

    if (dateFilter === 'today') {
      return tradeDate.toDateString() === now.toDateString();
    }
    if (dateFilter === 'week') {
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return tradeDate >= oneWeekAgo;
    }
    if (dateFilter === 'month') {
      return tradeDate.getMonth() === now.getMonth() && tradeDate.getFullYear() === now.getFullYear();
    }
    return true;
  });

  const runningCount = tradeHistory.filter(
    (t) => (t._resolvedState || normalizeTradeState(t)) === 'RUNNING'
  ).length;
  const closedCount = tradeHistory.filter(
    (t) => (t._resolvedState || normalizeTradeState(t)) === 'CLOSED'
  ).length;

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedTrades = filteredTrades.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4 w-full">
      {/* Table Header & Filter Controls */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <History className="w-4 h-4 text-[#000066]" />
          <h3 className="font-extrabold text-xs text-slate-900">Trade Activity</h3>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold text-slate-600 ml-1">
            <button
              type="button"
              onClick={() => { setPositionFilter('all'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                positionFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              All ({tradeHistory.length})
            </button>
            <button
              type="button"
              onClick={() => { setPositionFilter('RUNNING'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                positionFilter === 'RUNNING' ? 'bg-emerald-600 text-white shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              Running ({runningCount})
            </button>
            <button
              type="button"
              onClick={() => { setPositionFilter('CLOSED'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                positionFilter === 'CLOSED' ? 'bg-slate-800 text-white shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              Closed ({closedCount})
            </button>
          </div>
        </div>

        {/* Date Filter Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold text-slate-600">
          <Calendar className="w-3.5 h-3.5 ml-1 text-slate-400" />
          <button
            type="button"
            onClick={() => { setDateFilter('all'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            All Time
          </button>
          <button
            type="button"
            onClick={() => { setDateFilter('today'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'today' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => { setDateFilter('week'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            This Week
          </button>
          <button
            type="button"
            onClick={() => { setDateFilter('month'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            This Month
          </button>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto min-h-[180px]">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="border-b border-slate-100 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              <th className="py-2 px-2">Ticket</th>
              <th className="py-2 px-2">Symbol</th>
              <th className="py-2 px-2">Type</th>
              <th className="py-2 px-2">State</th>
              <th className="py-2 px-2">Lots</th>
              <th className="py-2 px-2">Open Price</th>
              <th className="py-2 px-2 text-right">Profit ($)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-700">
            {paginatedTrades.length > 0 ? (
              paginatedTrades.map((trade) => {
                const isRunning = (trade._resolvedState || normalizeTradeState(trade)) === 'RUNNING';
                const profitNum = Number(trade.profit || 0);
                return (
                  <tr key={trade.id || trade.ticket} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-2 text-slate-400 font-mono text-[11px]">{trade.ticket || trade.id}</td>
                    <td className="py-2.5 px-2 text-slate-900 font-black">{trade.symbol}</td>
                    <td className="py-2.5 px-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${
                        String(trade.type).toUpperCase() === 'BUY' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}>
                        {String(trade.type).toUpperCase() === 'BUY' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {String(trade.type).toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      {isRunning ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Running
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-600">
                          Closed
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono">{Number(trade.lots || trade.volume || 0).toFixed(2)}</td>
                    <td className="py-2.5 px-2 font-mono text-slate-600">{formatPrice(trade.openPrice ?? trade.open_price)}</td>
                    <td className={`py-2.5 px-2 text-right font-black font-mono ${
                      profitNum >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}>
                      {profitNum >= 0 ? `+${profitNum.toFixed(2)}` : profitNum.toFixed(2)}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="7" className="py-8 text-center text-xs text-slate-400 font-medium">
                  No trade activity recorded for this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-semibold text-slate-500">
        <span>Showing {paginatedTrades.length} of {filteredTrades.length} trades</span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(Math.min(p, totalPages) - 1, 1))}
            disabled={safePage === 1}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span>Page {safePage} of {totalPages}</span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(Math.min(p, totalPages) + 1, totalPages))}
            disabled={safePage === totalPages || filteredTrades.length === 0}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
