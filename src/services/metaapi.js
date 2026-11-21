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
  } = credentials || {};

  try {
    const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || '/api/connect-mt5';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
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