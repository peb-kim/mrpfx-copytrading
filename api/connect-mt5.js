export default async function handler(req, res) {
  const token = process.env.META_API_TOKEN;
  const strategyId = process.env.META_API_STRATEGY_ID;
  const baseUrl = (
    process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai'
  ).replace(/\/$/, '');

  const rawCopyFactoryUrl = (
    process.env.META_API_COPYFACTORY_URL || 'https://copyfactory-api-v1.london.agiliumtrade.ai'
  ).replace(/\/$/, '');

  // Ensure CopyFactory base always ends with /users/current without duplicating it
  const copyFactoryBaseUrl = rawCopyFactoryUrl.endsWith('/users/current')
    ? rawCopyFactoryUrl
    : `${rawCopyFactoryUrl}/users/current`;

  if (!token) {
    return res.status(500).json({
      message: 'System setup incomplete. Please contact support.',
    });
  }

  // =========================================================================
  // 1. GET ROUTE: Account Metrics Polling (Direct Terminal Info Fetch)
  // =========================================================================
  if (req.method === 'GET') {
    const { accountNumber, metaAccountId } = req.query || {};

    if (!accountNumber && !metaAccountId) {
      return res.status(400).json({ message: 'Account identifier is required.' });
    }

    try {
      const accountsUrl = `${baseUrl}/users/current/accounts`;
      const response = await fetch(accountsUrl, {
        method: 'GET',
        headers: { 'auth-token': token },
      });

      const accounts = await response.json();

      if (!response.ok || !Array.isArray(accounts)) {
        return res.status(400).json({ message: 'Failed to fetch account metrics.' });
      }

      let match = null;
      if (metaAccountId) {
        match = accounts.find((acc) => acc.id === metaAccountId);
      }
      if (!match && accountNumber) {
        match = accounts.find((acc) => String(acc.login).trim() === String(accountNumber).trim());
      }

      if (!match) {
        return res.status(404).json({ message: 'Account not found on MetaApi.' });
      }

      const isConnected = match.state === 'DEPLOYED' && match.connectionStatus === 'CONNECTED';

      let balance = match.balance || 0;
      let equity = match.equity || 0;
      let margin = match.margin || 0;
      let freeMargin = match.freeMargin || 0;

      if (isConnected) {
        try {
          const infoRes = await fetch(
            `${baseUrl}/users/current/accounts/${match.id}/account-information`,
            {
              method: 'GET',
              headers: { 'auth-token': token },
            }
          );
          if (infoRes.ok) {
            const infoData = await infoRes.json();
            balance = infoData.balance ?? balance;
            equity = infoData.equity ?? equity;
            margin = infoData.margin ?? margin;
            freeMargin = infoData.freeMargin ?? freeMargin;
          }
        } catch (infoErr) {
          console.warn('Detailed account info fallback used summary metrics:', infoErr);
        }
      }

      return res.status(200).json({
        success: true,
        data: {
          accountId: match.id,
          state: match.state,
          connectionStatus: match.connectionStatus,
          isConnected,
          balance,
          equity,
          margin,
          freeMargin,
          totalPnL: equity - balance,
        },
      });
    } catch (err) {
      console.error('Polling error:', err);
      return res.status(500).json({ message: 'Error syncing live metrics.' });
    }
  }

  // =========================================================================
  // 2. POST ROUTE: Account Connection & CopyFactory Synchronization
  // =========================================================================
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed.' });
  }

  const {
    broker,
    server,
    accountNumber,
    password,
    riskSettings,
    tradePreferences,
    action,
    subscriberSubscriptionId,
    metaAccountId,
  } = req.body || {};

  try {
    let subscriberAccountId = metaAccountId || null;
    const accountsEndpoint = `${baseUrl}/users/current/accounts`;

    // -----------------------------------------------------------------------
    // A. Deduplication & Provisioning Phase
    // -----------------------------------------------------------------------
    if (action !== 'update_risk') {
      if (subscriberAccountId) {
        try {
          const checkRes = await fetch(`${accountsEndpoint}/${subscriberAccountId}`, {
            method: 'GET',
            headers: { 'auth-token': token },
          });
          if (!checkRes.ok) {
            subscriberAccountId = null;
          }
        } catch (e) {
          subscriberAccountId = null;
        }
      }

      if (!subscriberAccountId) {
        try {
          const existingRes = await fetch(accountsEndpoint, {
            method: 'GET',
            headers: { 'auth-token': token },
          });

          if (existingRes.ok) {
            const existingAccounts = await existingRes.json();
            if (Array.isArray(existingAccounts)) {
              const cleanLogin = String(accountNumber).trim();
              const cleanServer = String(server || '').trim().toLowerCase();

              const match = existingAccounts.find((acc) => {
                const accLogin = String(acc.login || '').trim();
                const accServer = String(acc.server || '').trim().toLowerCase();
                return accLogin === cleanLogin && (!cleanServer || accServer === cleanServer);
              });

              if (match) {
                subscriberAccountId = match.id;
              }
            }
          }
        } catch (lookupErr) {
          console.warn('Account lookup warning:', lookupErr);
        }
      }

      if (!subscriberAccountId) {
        const provisionRes = await fetch(accountsEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'auth-token': token,
          },
          body: JSON.stringify({
            name: `MR P FX Subscriber - ${accountNumber}`,
            type: 'cloud',
            login: String(accountNumber).trim(),
            password: String(password),
            server: String(server).trim(),
            platform: 'mt5',
            application: 'CopyFactory',
            copyFactoryRoles: ['SUBSCRIBER'],
            magic: 100001,
          }),
        });

        const accountData = await provisionRes.json();

        if (!provisionRes.ok) {
          const rawMsg = (accountData.message || '').toLowerCase();
          let userFriendlyMessage = 'Unable to connect trading account. Please verify your details.';

          if (
            rawMsg.includes('invalid credentials') ||
            rawMsg.includes('auth') ||
            rawMsg.includes('login') ||
            rawMsg.includes('password')
          ) {
            userFriendlyMessage =
              'Incorrect login ID or investor password. Please double-check your credentials and try again.';
          } else if (rawMsg.includes('server') || rawMsg.includes('broker')) {
            userFriendlyMessage =
              'Trading server not found. Please confirm your broker server name (e.g. Exness-MT5Real).';
          } else if (
            rawMsg.includes('top up') ||
            rawMsg.includes('subscription') ||
            rawMsg.includes('limit') ||
            rawMsg.includes('quota')
          ) {
            userFriendlyMessage =
              'Connection service limit reached or undergoing maintenance. Please contact support.';
          }

          return res.status(400).json({ message: userFriendlyMessage });
        }

        subscriberAccountId = accountData.id;
      }
    }

    // -----------------------------------------------------------------------
    // B. CopyFactory Strategy Subscription Linking / Mid-Session Updating
    // -----------------------------------------------------------------------
    let activeSubscriptionId = subscriberSubscriptionId || null;
    let copyFactoryWarning = null;

    if (strategyId && subscriberAccountId) {
      try {
        const isUpdate = action === 'update_risk';

        const targetUrl =
          isUpdate && activeSubscriptionId
            ? `${copyFactoryBaseUrl}/strategies/${strategyId}/subscriptions/${activeSubscriptionId}`
            : `${copyFactoryBaseUrl}/strategies/${strategyId}/subscriptions`;

        const httpMethod = isUpdate && activeSubscriptionId ? 'PUT' : 'POST';

        const allowedSymbolsList = tradePreferences?.allowedSymbols
          ? Object.keys(tradePreferences.allowedSymbols).filter((sym) => tradePreferences.allowedSymbols[sym])
          : undefined;

        const allowedSidesList =
          tradePreferences?.tradeDirection === 'buy_only'
            ? ['buy']
            : tradePreferences?.tradeDirection === 'sell_only'
            ? ['sell']
            : ['buy', 'sell'];

        const subscriptionPayload = {
          subscriberAccountId: subscriberAccountId,
          mode: riskSettings?.mode === 'fixed_lot' ? 'fixed' : 'proportional',
          multiplier:
            riskSettings?.mode === 'fixed_lot'
              ? undefined
              : riskSettings?.riskPerTrade
              ? Number(riskSettings.riskPerTrade) / 1.5
              : 1,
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
          const subErrData = await subRes.json().catch(() => ({}));
          copyFactoryWarning = subErrData.message || 'CopyFactory subscription linking returned an error.';
          console.warn('CopyFactory linking warning:', subErrData);
        }
      } catch (subErr) {
        copyFactoryWarning = subErr?.cause?.code || subErr?.message || 'CopyFactory connection error.';
        console.error('CopyFactory subscription execution error:', subErr);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        accountId: subscriberAccountId,
        subscriptionId: activeSubscriptionId,
        copyFactoryWarning,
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
    console.error('MetaApi Proxy Execution Error:', err);
    return res.status(500).json({
      message: 'Connection process encountered an error. Please try again.',
    });
  }
}