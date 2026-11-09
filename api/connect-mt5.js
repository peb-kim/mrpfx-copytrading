export default async function handler(req, res) {
  const token = process.env.META_API_TOKEN;
  const strategyId = process.env.META_API_STRATEGY_ID;
  const baseUrl = process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';

  if (!token) {
    return res.status(500).json({ 
      message: 'System setup incomplete. Please contact support.' 
    });
  }

  // --- GET ROUTE: Background Account Polling ---
  if (req.method === 'GET') {
    const { accountNumber } = req.query || {};

    if (!accountNumber) {
      return res.status(400).json({ message: 'Account number is required.' });
    }

    try {
      const accountsUrl = `${baseUrl.replace(/\/$/, '')}/users/current/accounts`;
      const response = await fetch(accountsUrl, {
        method: 'GET',
        headers: { 'auth-token': token },
      });

      const accounts = await response.json();

      if (!response.ok || !Array.isArray(accounts)) {
        return res.status(400).json({ message: 'Failed to fetch account metrics.' });
      }

      const match = accounts.find((acc) => String(acc.login) === String(accountNumber));

      if (!match) {
        return res.status(404).json({ message: 'Account not found.' });
      }

      return res.status(200).json({
        success: true,
        data: {
          balance: match.balance || 0,
          equity: match.equity || 0,
          margin: match.margin || 0,
          freeMargin: match.freeMargin || 0,
          totalPnL: (match.equity || 0) - (match.balance || 0),
        },
      });
    } catch (err) {
      console.error('Polling error:', err);
      return res.status(500).json({ message: 'Error syncing live metrics.' });
    }
  }

  // --- POST ROUTE: Provisioning & Subscription / Mid-Session Update ---
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed.' });
  }

  const { broker, server, accountNumber, password, riskSettings, tradePreferences, action, subscriberSubscriptionId, metaAccountId } = req.body || {};

  try {
    const copyFactoryBaseUrl = 'https://copy-factory-api-v1.agiliumtrade.agiliumtrade.ai/users/current';
    let subscriberAccountId = metaAccountId || null;

    const provisionUrl = `${baseUrl.replace(/\/$/, '')}/users/current/accounts`;

    // 1. Check if account is already provisioned in MetaApi to prevent duplicate instances
    if (action !== 'update_risk') {
      try {
        const existingRes = await fetch(provisionUrl, {
          method: 'GET',
          headers: { 'auth-token': token },
        });
        const existingAccounts = await existingRes.json();

        const existingMatch = Array.isArray(existingAccounts)
          ? existingAccounts.find((acc) => String(acc.login) === String(accountNumber))
          : null;

        if (existingMatch) {
          subscriberAccountId = existingMatch.id;
        }
      } catch (lookupErr) {
        console.warn('Could not check existing accounts, proceeding with provisioning:', lookupErr);
      }

      // If not found, provision a new cloud account instance
      if (!subscriberAccountId) {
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
          const rawMsg = (accountData.message || '').toLowerCase();
          let userFriendlyMessage = 'Unable to connect trading account. Please verify your details.';

          if (rawMsg.includes('invalid credentials') || rawMsg.includes('auth') || rawMsg.includes('login') || rawMsg.includes('password')) {
            userFriendlyMessage = 'Incorrect login ID or investor password. Please double-check your credentials and try again.';
          } else if (rawMsg.includes('server') || rawMsg.includes('broker')) {
            userFriendlyMessage = 'Trading server not found. Please confirm your broker server name (e.g. Exness-MT5Real).';
          } else if (rawMsg.includes('top up') || rawMsg.includes('subscription') || rawMsg.includes('limit') || rawMsg.includes('quota')) {
            userFriendlyMessage = 'Connection service is currently undergoing routine maintenance. Please try again in a few minutes or contact support.';
          } else if (provisionRes.status === 400) {
            userFriendlyMessage = 'Account details could not be verified. Please check your account credentials.';
          }

          return res.status(400).json({ message: userFriendlyMessage });
        }

        subscriberAccountId = accountData.id;
      }
    }

    let activeSubscriptionId = subscriberSubscriptionId || null;

    // 2. Link or Update subscriber subscription on Master Strategy with Risk, Instruments & Trade Directions
    if (strategyId) {
      try {
        const isUpdate = action === 'update_risk';
        
        const targetUrl = isUpdate && activeSubscriptionId
          ? `${copyFactoryBaseUrl}/strategies/${strategyId}/subscriptions/${activeSubscriptionId}`
          : `${copyFactoryBaseUrl}/strategies/${strategyId}/subscriptions`;
          
        const httpMethod = isUpdate && activeSubscriptionId ? 'PUT' : 'POST';
        
        // Extract allowed instruments (e.g. ['XAUUSD', 'USTEC'])
        const allowedSymbolsList = tradePreferences?.allowedSymbols
          ? Object.keys(tradePreferences.allowedSymbols).filter((sym) => tradePreferences.allowedSymbols[sym])
          : undefined;

        // Map trade direction preference to CopyFactory allowedSides
        const allowedSidesList = tradePreferences?.tradeDirection === 'buy_only'
          ? ['buy']
          : tradePreferences?.tradeDirection === 'sell_only'
          ? ['sell']
          : ['buy', 'sell'];

        // Map risk settings to CopyFactory specifications
        const subscriptionPayload = {
          subscriberAccountId: subscriberAccountId,
          mode: riskSettings?.mode === 'fixed_lot' ? 'fixed' : 'proportional',
          multiplier: riskSettings?.mode === 'fixed_lot' ? undefined : (riskSettings?.riskPerTrade ? riskSettings.riskPerTrade / 1.5 : 1),
          fixedVolume: riskSettings?.mode === 'fixed_lot' ? Number(riskSettings.fixedLotSize || 0.10) : undefined,
          maxRisk: riskSettings?.maxOverallLoss ? Number(riskSettings.maxOverallLoss) / 100 : 0.10,
          includedSymbols: allowedSymbolsList && allowedSymbolsList.length > 0 ? allowedSymbolsList : undefined,
          allowedSides: allowedSidesList,
        };

        const subRes = await fetch(targetUrl, {
          method: httpMethod,
          headers: {
            'Content-Type': 'application/json',
            'auth-token': token,
          },
          body: JSON.stringify(subscriptionPayload),
        });

        if (subRes.ok) {
          const subData = await subRes.json().catch(() => ({}));
          if (subData.id) {
            activeSubscriptionId = subData.id;
          }
        } else {
          console.warn('Strategy linking warning for account:', subscriberAccountId);
        }
      } catch (subErr) {
        console.error('Failed to attach/update subscriber to strategy:', subErr);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        accountId: subscriberAccountId,
        subscriptionId: activeSubscriptionId,
        broker,
        server,
        accountNumber,
        balance: 0,
        equity: 0,
        margin: 0,
        freeMargin: 0,
        totalPnL: 0,
      },
    });

  } catch (err) {
    console.error('MetaApi Proxy Error:', err);
    return res.status(500).json({ 
      message: 'Connection timed out. Please check your internet connection and try again.' 
    });
  }
}