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
    const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || '/api/connect-mt5';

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
        accountId,
        subscriberAccountId,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Connection failed. Please check your account details.',
      };
    }

    return {
      success: true,
      data: data.data || data,
    };
  } catch (error) {
    return {
      success: false,
      message: 'Network error. Could not reach connection server.',
    };
  }
}

export async function pollMT5Metrics({ accountNumber, metaAccountId }) {
  try {
    const baseEndpoint = import.meta.env.VITE_BACKEND_ENDPOINT || '/api/connect-mt5';
    const params = new URLSearchParams();
    if (metaAccountId) params.set('metaAccountId', metaAccountId);
    if (accountNumber) params.set('accountNumber', accountNumber);

    const response = await fetch(`${baseEndpoint}?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const data = await response.json();
    if (!response.ok) {
      return { success: false, message: data.message || 'Sync error' };
    }

    return { success: true, data: data.data || data };
  } catch {
    return { success: false, message: 'Network error' };
  }
}