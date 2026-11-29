export async function connectMT5Account(credentials) {
  const {
    broker,
    server,
    accountNumber,
    password,
    metaAccountId,
    riskSettings,
    tradePreferences,
    action,
    subscriberSubscriptionId,
    isCopying,
    adminKey,
    strategyId,
    strategyName,
    accountId,
    subscriberAccountId,
  } = credentials || {};

  try {
    const headers = {
      'Content-Type': 'application/json',
    };
    if (adminKey) {
      headers['x-admin-key'] = adminKey;
    }

    const response = await fetch('/api/connect-mt5', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        role: action === 'setup_master' ? 'master' : 'subscriber',
        broker,
        server,
        login: accountNumber,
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
        accountId,
        subscriberAccountId,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        message: data.error || data.message || 'Connection failed. Please check your account details.',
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

export async function updateSubscriberSettings(payload) {
  try {
    const response = await fetch('/api/update-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        success: false,
        message: data.error || data.message || 'Unable to sync settings.',
      };
    }

    return {
      success: true,
      data: data.account || data,
    };
  } catch {
    return {
      success: false,
      message: 'Network error updating settings.',
    };
  }
}

export async function pollMT5Metrics({ accountNumber, metaAccountId }) {
  try {
    const params = new URLSearchParams();
    if (metaAccountId) params.set('metaAccountId', metaAccountId);
    if (accountNumber) params.set('accountNumber', accountNumber);

    const response = await fetch(`/api/get-status?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const data = await response.json();
    if (!response.ok) {
      return { success: false, message: data.error || data.message || 'Sync error' };
    }

    const subscribers = Array.isArray(data.subscribers) ? data.subscribers : [];
    const matched = subscribers.find(
      (s) =>
        (metaAccountId && s.id === metaAccountId) ||
        (accountNumber && String(s.login) === String(accountNumber))
    );

    if (!matched) {
      return { success: false, message: 'Account not found in database.' };
    }

    const isConnected = matched.status === 'CONNECTED';
    const isValidating = matched.status === 'CONNECTING';

    const tradeHistory = (Array.isArray(data.events) ? data.events : [])
      .filter((ev) => !matched.id || ev.subscriber_id === matched.id)
      .map((ev) => ({
        id: ev.master_ticket || ev.id,
        ticket: ev.master_ticket || ev.id,
        symbol: ev.mapped_symbol || ev.symbol,
        type: ev.side,
        lots: ev.volume,
        openPrice: 0,
        profit: 0,
        timestamp: ev.created_at,
      }));

    return {
      success: true,
      data: {
        accountId: matched.id,
        isConnected,
        isValidating,
        connectionStatus: matched.last_error || matched.status,
        balance: Number(matched.balance || 0),
        equity: Number(matched.equity || 0),
        margin: 0,
        freeMargin: Number(matched.equity || 0),
        totalPnL: Number((matched.equity || 0) - (matched.balance || 0)),
        tradeHistory,
      },
    };
  } catch {
    return { success: false, message: 'Network error' };
  }
}