import React, { useState } from 'react';
import { History, TrendingUp, TrendingDown, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCopyTrading } from '../../context/CopyTradingContext';

export default function TradeHistoryTable() {
  const { state } = useCopyTrading();
  const { tradeHistory } = state;

  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'week' | 'month'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Simple date filter logic
  const filteredTrades = tradeHistory.filter((trade) => {
    if (dateFilter === 'all') return true;
    if (dateFilter === 'today') return trade.timestamp.startsWith('2026-11-05');
    if (dateFilter === 'week') return trade.timestamp.startsWith('2026-11');
    if (dateFilter === 'month') return trade.timestamp.startsWith('2026-11');
    return true;
  });

  const totalPages = Math.ceil(filteredTrades.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTrades = filteredTrades.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4 w-full">
      {/* Table Header & Date Filter Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#000066]" />
          <h3 className="font-extrabold text-xs text-slate-900">Trade Activity</h3>
        </div>

        {/* Date Filter Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold text-slate-600">
          <Calendar className="w-3.5 h-3.5 ml-1 text-slate-400" />
          <button
            onClick={() => { setDateFilter('all'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            All Time
          </button>
          <button
            onClick={() => { setDateFilter('today'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'today' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            Today
          </button>
          <button
            onClick={() => { setDateFilter('week'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            This Week
          </button>
          <button
            onClick={() => { setDateFilter('month'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${dateFilter === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
          >
            This Month
          </button>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto min-h-[180px]">
        <table className="w-full text-left border-collapse min-w-[500px]">
          <thead>
            <tr className="border-b border-slate-100 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              <th className="py-2 px-2">Ticket</th>
              <th className="py-2 px-2">Symbol</th>
              <th className="py-2 px-2">Type</th>
              <th className="py-2 px-2">Lots</th>
              <th className="py-2 px-2">Open Price</th>
              <th className="py-2 px-2 text-right">Profit ($)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-700">
            {paginatedTrades.length > 0 ? (
              paginatedTrades.map((trade) => (
                <tr key={trade.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-2 text-slate-400 font-mono text-[11px]">{trade.id}</td>
                  <td className="py-2.5 px-2 text-slate-900 font-black">{trade.symbol}</td>
                  <td className="py-2.5 px-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${
                      trade.type === 'BUY' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {trade.type === 'BUY' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {trade.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 font-mono">{trade.lots.toFixed(2)}</td>
                  <td className="py-2.5 px-2 font-mono text-slate-600">{trade.openPrice.toFixed(2)}</td>
                  <td className={`py-2.5 px-2 text-right font-black font-mono ${
                    trade.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}>
                    {trade.profit >= 0 ? `+${trade.profit.toFixed(2)}` : trade.profit.toFixed(2)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="py-8 text-center text-xs text-slate-400 font-medium">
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
            onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            disabled={currentPage === 1}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span>Page {currentPage} of {totalPages}</span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}