const API_BASE = '/api';

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, message: text };
  }
}

export async function connectMT5Account(credentials) {
  const {
    broker,
    server,
    accountNumber,
    password,
    metaAccountId,
    accountId,
    riskSettings,
    tradePreferences,
    action,
    subscriberSubscriptionId,
    isCopying,
    adminKey,
    strategyId,
    strategyName,
    subscriberAccountId,
  } = credentials || {};

  try {
    const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || `${API_BASE}/connect-mt5`;

    const headers = {
      'Content-Type': 'application/json',
    };
    if (adminKey) {
      headers['x-admin-key'] = adminKey;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        broker,
        server,
        accountNumber,
        password,
        metaAccountId: metaAccountId || null,
        riskSettings,
        tradePreferences,
        action,
        subscriberSubscriptionId: subscriberSubscriptionId || null,
        isCopying,
        strategyId,
        strategyName,
        accountId: accountId || metaAccountId || null,
        subscriberAccountId,
      }),
    });

    const data = await parseJsonSafe(response);

    if (!response.ok || data?.success === false) {
      return {
        success: false,
        message:
          data?.message || 'Connection failed. Please check your login details or server name.',
        statusCode: response.status,
      };
    }

    return {
      success: true,
      data: data.data || data,
    };
  } catch {
    return {
      success: false,
      message: 'Network error. Could not reach connection server.',
    };
  }
}

export async function adminControlRequest(payload, adminKey) {
  try {
    const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || `${API_BASE}/connect-mt5`;
    const headers = {
      'Content-Type': 'application/json',
    };
    if (adminKey) {
      headers['x-admin-key'] = adminKey;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(response);

    if (!response.ok || data?.success === false) {
      return {
        success: false,
        message: data?.message || 'Admin request failed.',
        statusCode: response.status,
      };
    }

    return {
      success: true,
      data: data.data || data,
    };
  } catch {
    return {
      success: false,
      message: 'Network error communicating with backend.',
    };
  }
}

export async function pollMT5Metrics({ accountNumber, metaAccountId, accountId }) {
  try {
    const params = new URLSearchParams();
    const targetId = accountId || metaAccountId;
    if (targetId) params.set('accountId', targetId);
    if (accountNumber) params.set('accountNumber', accountNumber);

    const response = await fetch(`${API_BASE}/get-status?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    const data = await parseJsonSafe(response);
    if (!response.ok || data?.error) {
      return {
        success: false,
        message: data?.error || 'Sync error',
        statusCode: response.status,
      };
    }

    const sub = Array.isArray(data?.subscribers)
      ? data.subscribers.find(
          (s) =>
            (targetId && s.id === targetId) ||
            (accountNumber && String(s.login).trim() === String(accountNumber).trim())
        ) || data.subscribers[0]
      : null;

    if (!sub) {
      return {
        success: true,
        data: {
          accountId: targetId || null,
          isConnected: false,
          isValidating: Boolean(targetId || accountNumber),
          connectionStatus: 'CONNECTING',
          balance: 0,
          equity: 0,
          margin: 0,
          freeMargin: 0,
          totalPnL: 0,
          tradeHistory: [],
        },
      };
    }

    const balance = Number(sub.balance ?? 0);
    const equity = Number(sub.equity ?? 0);
    const isConnected = sub.status === 'CONNECTED';
    const isValidating = sub.status === 'CONNECTING';

    const tradeHistory = (Array.isArray(data?.events) ? data.events : [])
      .filter((ev) => !ev.subscriber_id || ev.subscriber_id === sub.id)
      .map((ev, idx) => {
        const action = String(ev.action || '').trim().toUpperCase();
        const isClosed = action === 'CLOSE' || action === 'CLOSED';
        return {
          id: ev.master_ticket || ev.id || `ev-${idx}`,
          ticket: ev.master_ticket || ev.id || `ev-${idx}`,
          master_ticket: ev.master_ticket ?? null,
          symbol: ev.mapped_symbol || ev.symbol || '',
          type: ev.side || '',
          action,
          status: isClosed ? 'CLOSED' : 'RUNNING',
          lots: Number(ev.volume ?? 0),
          volume: Number(ev.volume ?? 0),
          openPrice: Number(ev.open_price ?? 0),
          closePrice: ev.close_price != null ? Number(ev.close_price) : null,
          profit: Number(ev.profit ?? 0),
          timestamp: ev.created_at || '',
          created_at: ev.created_at || '',
        };
      });

    return {
      success: true,
      data: {
        accountId: sub.id,
        metaAccountId: sub.id,
        state: sub.status === 'STOPPED' ? 'UNDEPLOYED' : 'DEPLOYED',
        connectionStatus: sub.status,
        isConnected,
        isValidating,
        balance,
        equity,
        margin: 0,
        freeMargin: equity,
        totalPnL: Number((equity - balance).toFixed(2)),
        isCopying: Boolean(sub.is_copying),
        tradeHistory,
      },
    };
  } catch {
    return { success: false, message: 'Network error' };
  }
}

export async function updateSubscriberSettings(payload) {
  try {
    const response = await fetch(`${API_BASE}/update-settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(response);
    if (!response.ok || data?.success === false) {
      return {
        success: false,
        message: data?.message || 'Unable to update settings.',
      };
    }

    return { success: true, data: data.data || data };
  } catch {
    return {
      success: false,
      message: 'Network error updating settings.',
    };
  }
}

export async function deleteSubscriberAccount({ accountId, metaAccountId, accountNumber }) {
  try {
    const response = await fetch(`${API_BASE}/delete-mt5`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: accountId || metaAccountId || null,
        metaAccountId: metaAccountId || accountId || null,
        accountNumber: accountNumber || null,
      }),
    });

    const data = await parseJsonSafe(response);
    if (!response.ok || data?.success === false) {
      return {
        success: false,
        message: data?.message || 'Unable to disconnect account.',
      };
    }

    return { success: true, data: data.data || data };
  } catch {
    return {
      success: false,
      message: 'Network error disconnecting account.',
    };
  }
}
