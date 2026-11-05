export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed.' });
    }
  
    const { broker, server, accountNumber, password } = req.body || {};
    const token = process.env.META_API_TOKEN;
    const strategyId = process.env.META_API_STRATEGY_ID;
    const baseUrl = process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
  
    if (!token) {
      return res.status(500).json({ 
        message: 'System setup incomplete. Please contact support.' 
      });
    }
  
    try {
      // 1. Provision user's MT5 account
      const provisionUrl = `${baseUrl.replace(/\/$/, '')}/users/current/accounts`;
      const provisionRes = await fetch(provisionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify({
          name: `MR P FX Subscriber - ${accountNumber}`,
          type: 'cloud',
          login: String(accountNumber),
          password: String(password),
          server: String(server),
          platform: 'mt5',
          application: 'MR P FX Copy Platform',
          magic: 100001,
        }),
      });
  
      const accountData = await provisionRes.json();
  
      if (!provisionRes.ok) {
        // Map common MetaApi failure status codes and messages to plain English
        const rawMsg = (accountData.message || '').toLowerCase();
        let userFriendlyMessage = 'Unable to connect trading account. Please verify your details.';
  
        if (rawMsg.includes('invalid credentials') || rawMsg.includes('auth') || rawMsg.includes('login') || rawMsg.includes('password')) {
          userFriendlyMessage = 'Incorrect login ID or investor password. Please double-check your credentials and try again.';
        } else if (rawMsg.includes('server') || rawMsg.includes('broker')) {
          userFriendlyMessage = 'Trading server not found. Please confirm your broker server name (e.g. Exness-MT5Real).';
        } else if (rawMsg.includes('top up') || rawMsg.includes('subscription') || rawMsg.includes('limit') || rawMsg.includes('quota')) {
          userFriendlyMessage = 'Connection service is currently undergoing routine maintenance. Please try again in a few minutes or contact support.';
        } else if (provisionRes.status === 400) {
          userFriendlyMessage = 'Account details could not be verified. Please check your account login, password, and server name.';
        }
  
        return res.status(400).json({ message: userFriendlyMessage });
      }
  
      const subscriberAccountId = accountData.id;
  
      // 2. Link account as a subscriber to the master strategy
      if (strategyId) {
        try {
          const copyTradingUrl = `https://copy-factory-api-v1.agiliumtrade.agiliumtrade.ai/users/current/strategies/${strategyId}/subscriptions`;
          
          const subRes = await fetch(copyTradingUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'auth-token': token,
            },
            body: JSON.stringify({
              subscriberAccountId: subscriberAccountId,
              riskMultiplier: 1,
            }),
          });
  
          if (!subRes.ok) {
            console.warn('Strategy linking warning for account:', subscriberAccountId);
          }
        } catch (subErr) {
          console.error('Failed to attach subscriber to strategy:', subErr);
        }
      }
  
      return res.status(200).json({
        success: true,
        data: {
          accountId: subscriberAccountId,
          broker,
          server,
          accountNumber,
          balance: accountData.balance || 0,
          equity: accountData.equity || 0,
          margin: accountData.margin || 0,
          freeMargin: accountData.freeMargin || 0,
          totalPnL: 0,
        }
      });
  
    } catch (err) {
      console.error('MetaApi Proxy Error:', err);
      return res.status(500).json({ 
        message: 'Connection timed out. Please check your internet connection and try again.' 
      });
    }
  }