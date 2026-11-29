const API_BASE = '/api';

async function parseResponseJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, message: text };
  }
}

export async function connectMT5Account(payload) {
  try {
    const response = await fetch(`${API_BASE}/connect-mt5`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await parseResponseJson(response);

    if (!response.ok || data.success === false) {
      return {
        success: false,
        message: data.message || `Connection failed (${response.status}).`,
        statusCode: response.status,
      };
    }

    return {
      success: true,
      data: data.data || data,
    };
  } catch (err) {
    return {
      success: false,
      message: err?.message || 'Network error. Could not reach connection server.',
    };
  }
}

export async function adminControlRequest(payload, adminKey) {
  try {
    const response = await fetch(`${API_BASE}/connect-mt5`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Key': adminKey || '',
      },
      body: JSON.stringify(payload),
    });

    const data = await parseResponseJson(response);

    if (!response.ok || data.success === false) {
      return {
        success: false,
        message: data.message || `Admin request failed (${response.status}).`,
        statusCode: response.status,
      };
    }

    return {
      success: true,
      data: data.data || data,
    };
  } catch (err) {
    return {
      success: false,
      message: err?.message || 'Network error. Could not reach admin server.',
    };
  }
}

export async function getAccountStatus(accountId) {
  try {
    const response = await fetch(
      `${API_BASE}/get-status?accountId=${encodeURIComponent(accountId)}`,
      { method: 'GET', cache: 'no-store' }
    );

    const data = await parseResponseJson(response);

    if (response.status === 404) {
      return { success: false, notFound: true, statusCode: 404 };
    }

    if (!response.ok || data.error) {
      return {
        success: false,
        message: data.error || `Status sync failed (${response.status}).`,
        statusCode: response.status,
      };
    }

    const sub = Array.isArray(data.subscribers)
      ? data.subscribers.find((s) => s.id === accountId)
      : null;

    if (!sub) {
      return { success: false, notFound: true, statusCode: 404 };
    }

    const master = data.master || null;
    const symbolMap = sub.symbol_map || {};
    const balance = Number(sub.balance || 0);
    const equity = Number(sub.equity || 0);

    const tradeHistory = (Array.isArray(data.events) ? data.events : [])
      .filter((ev) => !ev.subscriber_id || ev.subscriber_id === accountId)
      .map((ev) => ({
        id: ev.id,
        ticket: ev.master_ticket || ev.id,
        symbol: ev.mapped_symbol || ev.symbol,
        type: ev.side,
        lots: Number(ev.volume || 0),
        openPrice: Number(ev.open_price || 0),
        profit: Number(ev.profit || 0),
        action: ev.action,
        detail: ev.detail,
        timestamp: ev.created_at,
      }));

    return {
      success: true,
      data: {
        accountId: sub.id,
        balance,
        equity,
        margin: 0,
        freeMargin: equity,
        totalPnL: Number((equity - balance).toFixed(2)),
        isConnected: sub.status === 'CONNECTED',
        isValidating: sub.status === 'CONNECTING',
        isCopying: Boolean(sub.is_copying),
        masterOnline: Boolean(master && master.status === 'CONNECTED'),
        riskSettings: {
          mode: sub.risk_mode || 'equity_percent',
          riskPerTrade:
            sub.risk_mode === 'fixed_lot' ? 1.5 : Number(sub.risk_value ?? 1.5),
          fixedLotSize:
            sub.risk_mode === 'fixed_lot' ? Number(sub.risk_value ?? 0.1) : 0.1,
          maxDailyLoss: Number(symbolMap.maxDailyLoss ?? 5.0),
          maxOverallLoss: Number(symbolMap.maxOverallLoss ?? 10.0),
        },
        tradePreferences: {
          allowedSymbols: symbolMap.allowedSymbols || {
            XAUUSD: true,
            US30: true,
            USTEC: true,
            BTCUSD: true,
          },
          tradeDirection: symbolMap.tradeDirection || 'both',
        },
        openPositions: [],
        tradeHistory,
        lastError: sub.last_error || null,
        lastUpdated: sub.last_heartbeat || sub.updated_at,
      },
    };
  } catch (err) {
    return {
      success: false,
      message: err?.message || 'Unable to sync account status.',
    };
  }
}

export async function updateAccountSettings(accountId, updates) {
  try {
    const response = await fetch(`${API_BASE}/update-settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, ...updates }),
    });

    const data = await parseResponseJson(response);

    if (!response.ok || data.success === false) {
      return {
        success: false,
        message: data.message || `Failed to save settings (${response.status}).`,
      };
    }

    return { success: true, data: data.data || data };
  } catch (err) {
    return {
      success: false,
      message: err?.message || 'Network error while updating settings.',
    };
  }
}

export async function disconnectMT5Account(accountId) {
  try {
    const response = await fetch(`${API_BASE}/delete-mt5`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId }),
    });

    const data = await parseResponseJson(response);
    return {
      success: response.ok && data.success !== false,
      message: data.message,
    };
  } catch (err) {
    return {
      success: false,
      message: err?.message || 'Failed to disconnect account.',
    };
  }
}