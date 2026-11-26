import crypto from 'crypto';

const isValidMetaApiId = (id) => typeof id === 'string' && id.trim().length >= 20;

const isLiveConnectionStatus = (status) =>
  status === 'CONNECTED' || status === 'PARTIALLY_CONNECTED';

const createTransactionId = () => crypto.randomBytes(16).toString('hex');

const getClientApiBaseUrl = (region) => {
  const cleanRegion = String(region || 'london').trim().toLowerCase() || 'london';
  return `https://mt-client-api-v1.${cleanRegion}.agiliumtrade.ai`;
};

const isAdminOnboardingMatch = (accountNumber, password) => {
  const configuredLogin = process.env.ADMIN_LOGIN;
  const configuredKey = process.env.ADMIN_ACCESS_KEY;
  if (!configuredLogin || !configuredKey) return false;
  return (
    String(accountNumber || '').trim() === String(configuredLogin).trim() &&
    String(password || '') === String(configuredKey)
  );
};

const isAdminAuthorized = (req) => {
  const configuredKey = process.env.ADMIN_ACCESS_KEY;
  if (!configuredKey) return false;
  const providedKey =
    req.headers['x-admin-key'] || req.body?.adminKey || req.query?.adminKey;
  return Boolean(providedKey && String(providedKey) === String(configuredKey));
};

async function ensureCopyFactoryAndDeploy({ baseUrl, token, accountId }) {
  try {
    await fetch(`${baseUrl}/users/current/accounts/${accountId}/enable-copy-factory-api`, {
      method: 'POST',
      headers: { 'auth-token': token, Accept: 'application/json' },
    });
  } catch (err) {
    console.warn('enable-copy-factory-api warning:', err);
  }

  try {
    const checkRes = await fetch(`${baseUrl}/users/current/accounts/${accountId}`, {
      method: 'GET',
      headers: { 'auth-token': token, Accept: 'application/json' },
    });
    if (checkRes.ok) {
      const acc = await checkRes.json();
      if (acc.state !== 'DEPLOYED') {
        await fetch(`${baseUrl}/users/current/accounts/${accountId}/deploy`, {
          method: 'POST',
          headers: { 'auth-token': token, Accept: 'application/json' },
        });
      }
      const refreshedRes = await fetch(`${baseUrl}/users/current/accounts/${accountId}`, {
        method: 'GET',
        headers: { 'auth-token': token, Accept: 'application/json' },
      });
      if (refreshedRes.ok) {
        return await refreshedRes.json();
      }
      return acc;
    }
  } catch (err) {
    console.warn('deploy check warning:', err);
  }
  return null;
}

async function buildSymbolConfigForSubscriber({
  token,
  accountId,
  region,
  allowedBaseSymbols,
}) {
  if (!Array.isArray(allowedBaseSymbols) || allowedBaseSymbols.length === 0) {
    return {
      includedSymbols: [],
      symbolMapping: [],
    };
  }

  const clientBase = getClientApiBaseUrl(region);
  const symbolMapping = [];
  const includedSet = new Set(allowedBaseSymbols);

  try {
    const symbolsRes = await fetch(
      `${clientBase}/users/current/accounts/${accountId}/symbols`,
      {
        method: 'GET',
        headers: {
          'auth-token': token,
          Accept: 'application/json',
        },
      }
    );

    if (symbolsRes.ok) {
      const symbolsData = await symbolsRes.json();
      const brokerSymbols = Array.isArray(symbolsData)
        ? symbolsData
            .map((item) => (typeof item === 'string' ? item : item?.symbol || item?.name || ''))
            .filter(Boolean)
        : [];

      const brokerSymbolMap = new Map(
        brokerSymbols.map((sym) => [sym.toLowerCase(), sym])
      );

      for (const baseSym of allowedBaseSymbols) {
        const cleanBase = String(baseSym).trim();
        if (!cleanBase) continue;

        const lowerBase = cleanBase.toLowerCase();
        const exactMatch = brokerSymbolMap.get(lowerBase);

        if (exactMatch) {
          includedSet.add(exactMatch);
          if (exactMatch !== cleanBase) {
            symbolMapping.push({ from: cleanBase, to: exactMatch });
          }
          continue;
        }

        const suffixedMatch = brokerSymbols.find((sym) => {
          const lowerSym = sym.toLowerCase();
          return (
            lowerSym.startsWith(lowerBase) &&
            lowerSym.length > lowerBase.length &&
            lowerSym.length <= lowerBase.length + 3
          );
        });

        if (suffixedMatch) {
          includedSet.add(suffixedMatch);
          symbolMapping.push({ from: cleanBase, to: suffixedMatch });
        }
      }
    }
  } catch (symErr) {
    console.warn('Broker symbol lookup warning (using base symbols):', symErr);
  }

  return {
    includedSymbols: Array.from(includedSet),
    symbolMapping,
  };
}

async function fetchAccountMetricsFromClientApi({ token, accountId, region, fallback }) {
  const clientBase = getClientApiBaseUrl(region);
  const headers = {
    'auth-token': token,
    Accept: 'application/json',
  };

  let balance = fallback?.balance ?? 0;
  let equity = fallback?.equity ?? 0;
  let margin = fallback?.margin ?? 0;
  let freeMargin = fallback?.freeMargin ?? 0;
  let tradeHistory = [];

  try {
    const infoRes = await fetch(
      `${clientBase}/users/current/accounts/${accountId}/account-information`,
      { method: 'GET', headers }
    );
    if (infoRes.ok) {
      const infoData = await infoRes.json();
      balance = infoData.balance ?? balance;
      equity = infoData.equity ?? equity;
      margin = infoData.margin ?? margin;
      freeMargin = infoData.freeMargin ?? freeMargin;
    }
  } catch (infoErr) {
    console.warn('Client API account-information fetch fallback:', infoErr);
  }

  try {
    const endIso = new Date().toISOString();
    const startIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const dealsRes = await fetch(
      `${clientBase}/users/current/accounts/${accountId}/history-deals/time/${encodeURIComponent(startIso)}/${encodeURIComponent(endIso)}`,
      { method: 'GET', headers }
    );
    if (dealsRes.ok) {
      const dealsData = await dealsRes.json();
      const rawDeals = Array.isArray(dealsData)
        ? dealsData
        : Array.isArray(dealsData?.deals)
        ? dealsData.deals
        : [];
      tradeHistory = rawDeals.slice(-50).reverse().map((deal, idx) => ({
        id: deal.id || deal.positionId || `deal-${idx}`,
        symbol: deal.symbol || '',
        type: deal.type || '',
        volume: deal.volume ?? 0,
        openPrice: deal.openPrice ?? deal.price ?? 0,
        closePrice: deal.price ?? 0,
        profit: deal.profit ?? 0,
        time: deal.time || '',
      }));
    }
  } catch (dealsErr) {
    console.warn('Client API history-deals fetch fallback:', dealsErr);
  }

  return {
    balance,
    equity,
    margin,
    freeMargin,
    totalPnL: Number(equity) - Number(balance),
    tradeHistory,
  };
}

async function provisionAccountWithRetry({
  accountsEndpoint,
  token,
  payload,
  maxAttempts = 8,
  delayMs = 2500,
}) {
  const transactionId = createTransactionId();
  let lastData = {};
  let lastStatus = 202;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(accountsEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'auth-token': token,
        'transaction-id': transactionId,
      },
      body: JSON.stringify(payload),
    });

    lastStatus = res.status;
    lastData = await res.json().catch(() => ({}));

    if (res.ok && res.status !== 202) {
      return { ok: true, status: res.status, data: lastData, pending: false };
    }

    const isAccepted = res.status === 202 || lastData?.error === 'AcceptedError';
    if (!isAccepted) {
      return { ok: false, status: res.status, data: lastData, pending: false };
    }

    if (isValidMetaApiId(lastData?.id)) {
      return { ok: true, status: res.status, data: lastData, pending: true };
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return { ok: true, status: lastStatus, data: lastData, pending: true };
}

export default async function handler(req, res) {
  const token = process.env.META_API_TOKEN;
  const strategyId = process.env.META_API_STRATEGY_ID || 'Omre';
  const baseUrl = (
    process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai'
  ).replace(/\/$/, '');

  const rawCopyFactoryUrl = (
    process.env.META_API_COPYFACTORY_URL || 'https://copyfactory-api-v1.london.agiliumtrade.ai'
  ).replace(/\/$/, '');

  const copyFactoryBaseUrl = rawCopyFactoryUrl.endsWith('/users/current')
    ? rawCopyFactoryUrl
    : `${rawCopyFactoryUrl}/users/current`;

  if (!token) {
    return res.status(500).json({
      message: 'System setup incomplete. Please contact support.',
    });
  }

  // =========================================================================
  // 1. GET ROUTE: Account Metrics, Trade History & Connection State Polling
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
        headers: { 'auth-token': token, Accept: 'application/json' },
      });

      const accounts = await response.json();

      if (!response.ok || !Array.isArray(accounts)) {
        return res.status(400).json({ message: 'Failed to fetch account metrics.' });
      }

      let match = null;
      if (isValidMetaApiId(metaAccountId)) {
        match = accounts.find((acc) => acc.id === metaAccountId || acc._id === metaAccountId);
      }
      if (!match && accountNumber) {
        match = accounts.find(
          (acc) => String(acc.login).trim() === String(accountNumber).trim()
        );
      }

      if (!match) {
        return res.status(200).json({
          success: true,
          data: {
            accountId: isValidMetaApiId(metaAccountId) ? metaAccountId : null,
            state: 'DEPLOYING',
            connectionStatus: 'PENDING_VALIDATION',
            isValidating: true,
            isConnected: false,
            balance: 0,
            equity: 0,
            margin: 0,
            freeMargin: 0,
            totalPnL: 0,
            tradeHistory: [],
          },
        });
      }

      const resolvedId = match.id || match._id;
      const isConnected =
        match.state === 'DEPLOYED' && isLiveConnectionStatus(match.connectionStatus);
      const isValidating = !isConnected;

      const metrics = isConnected
        ? await fetchAccountMetricsFromClientApi({
            token,
            accountId: resolvedId,
            region: match.region,
            fallback: match,
          })
        : {
            balance: match.balance || 0,
            equity: match.equity || 0,
            margin: match.margin || 0,
            freeMargin: match.freeMargin || 0,
            totalPnL: (match.equity || 0) - (match.balance || 0),
            tradeHistory: [],
          };

      return res.status(200).json({
        success: true,
        data: {
          accountId: resolvedId,
          region: match.region || 'london',
          state: match.state,
          connectionStatus: match.connectionStatus,
          isValidating,
          isConnected,
          ...metrics,
        },
      });
    } catch (err) {
      console.error('Polling error:', err);
      return res.status(500).json({ message: 'Error syncing live metrics.' });
    }
  }

  // =========================================================================
  // 2. POST ROUTE: Admin Actions, Onboarding Detection & CopyFactory 2 Sync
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
    metaAccountId,
    isCopying,
  } = req.body || {};

  const accountsEndpoint = `${baseUrl}/users/current/accounts`;

  try {
    // -----------------------------------------------------------------------
    // 2A. Protected Admin Actions (requires x-admin-key === ADMIN_ACCESS_KEY)
    // -----------------------------------------------------------------------
    const adminActions = [
      'admin_overview',
      'setup_master',
      'delete_account',
      'delete_strategy',
      'delete_subscriber',
    ];

    if (action && adminActions.includes(action)) {
      if (!isAdminAuthorized(req)) {
        return res.status(401).json({ message: 'Unauthorized admin request.' });
      }

      if (action === 'admin_overview') {
        const [accountsRes, strategiesRes] = await Promise.all([
          fetch(accountsEndpoint, {
            method: 'GET',
            headers: { 'auth-token': token, Accept: 'application/json' },
          }),
          fetch(`${copyFactoryBaseUrl}/configuration/strategies`, {
            method: 'GET',
            headers: { 'auth-token': token, Accept: 'application/json' },
          }),
        ]);

        const accounts = accountsRes.ok ? await accountsRes.json().catch(() => []) : [];
        const strategies = strategiesRes.ok ? await strategiesRes.json().catch(() => []) : [];

        return res.status(200).json({
          success: true,
          data: {
            accounts: Array.isArray(accounts) ? accounts : [],
            strategies: Array.isArray(strategies) ? strategies : [],
          },
        });
      }

      if (action === 'setup_master') {
        const targetStrategyId = String(req.body.strategyId || strategyId).trim();
        const targetStrategyName = String(req.body.strategyName || 'MR P FX Master Strategy').trim();
        const cleanLogin = String(accountNumber || '').trim();
        const cleanServer = String(server || '').trim();

        if (!cleanLogin || !password || !cleanServer || !targetStrategyId) {
          return res.status(400).json({
            message: 'Master login, trading password, broker server, and strategy ID are required.',
          });
        }

        let masterAccountId = null;

        const existingRes = await fetch(accountsEndpoint, {
          method: 'GET',
          headers: { 'auth-token': token, Accept: 'application/json' },
        });
        if (existingRes.ok) {
          const existingAccounts = await existingRes.json().catch(() => []);
          if (Array.isArray(existingAccounts)) {
            const match = existingAccounts.find(
              (acc) =>
                String(acc.login || '').trim() === cleanLogin &&
                String(acc.server || '').trim().toLowerCase() === cleanServer.toLowerCase()
            );
            masterAccountId = match?.id || match?._id || null;
          }
        }

        if (!masterAccountId) {
          const provisionResult = await provisionAccountWithRetry({
            accountsEndpoint,
            token,
            payload: {
              name: `MR P FX Master - ${cleanLogin}`,
              type: 'cloud-g2',
              login: cleanLogin,
              password: String(password),
              server: cleanServer,
              platform: 'mt5',
              region: 'london',
              application: 'MetaApi',
              copyFactoryRoles: ['PROVIDER'],
              copyFactoryResourceSlots: 1,
              magic: 0,
            },
          });

          if (!provisionResult.ok) {
            return res.status(400).json({
              message:
                provisionResult.data?.message || 'Failed to provision Master MT5 account.',
            });
          }

          masterAccountId = provisionResult.data?.id || provisionResult.data?._id;
        }

        if (!isValidMetaApiId(masterAccountId)) {
          return res.status(400).json({
            message: 'Master account provisioning is still initializing. Try again in a few seconds.',
          });
        }

        const refreshedAcc = await ensureCopyFactoryAndDeploy({
          baseUrl,
          token,
          accountId: masterAccountId,
        });

        const strategyRes = await fetch(
          `${copyFactoryBaseUrl}/configuration/strategies/${encodeURIComponent(targetStrategyId)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'auth-token': token,
            },
            body: JSON.stringify({
              name: targetStrategyName,
              description: 'MR P FX Primary Copy Trading Strategy',
              accountId: masterAccountId,
              copyStopLoss: true,
              copyTakeProfit: true,
              reverse: false,
              skipPendingOrders: true,
              tradeSizeScaling: {
                mode: 'balance',
                forceTinyTrades: true,
              },
            }),
          }
        );

        if (!strategyRes.ok) {
          const errData = await strategyRes.json().catch(() => ({}));
          return res.status(400).json({
            message: errData.message || 'Master deployed, but failed to configure CopyFactory strategy.',
          });
        }

        return res.status(200).json({
          success: true,
          data: {
            masterAccountId,
            strategyId: targetStrategyId,
            state: refreshedAcc?.state || 'DEPLOYED',
            connectionStatus: refreshedAcc?.connectionStatus || 'DEPLOYING',
          },
        });
      }

      if (action === 'delete_account') {
        const targetId = req.body.accountId;
        if (!isValidMetaApiId(targetId)) {
          return res.status(400).json({ message: 'Valid accountId is required.' });
        }
        await fetch(`${accountsEndpoint}/${targetId}/undeploy`, {
          method: 'POST',
          headers: { 'auth-token': token },
        }).catch(() => {});
        const delRes = await fetch(`${accountsEndpoint}/${targetId}`, {
          method: 'DELETE',
          headers: { 'auth-token': token },
        });
        if (!delRes.ok && delRes.status !== 404) {
          const errData = await delRes.json().catch(() => ({}));
          return res.status(400).json({ message: errData.message || 'Failed to delete account.' });
        }
        return res.status(200).json({ success: true, data: { deletedAccountId: targetId } });
      }

      if (action === 'delete_strategy') {
        const targetStrategyId = String(req.body.strategyId || '').trim();
        if (!targetStrategyId) {
          return res.status(400).json({ message: 'strategyId is required.' });
        }
        const delRes = await fetch(
          `${copyFactoryBaseUrl}/configuration/strategies/${encodeURIComponent(targetStrategyId)}`,
          {
            method: 'DELETE',
            headers: { 'auth-token': token },
          }
        );
        if (!delRes.ok && delRes.status !== 404) {
          const errData = await delRes.json().catch(() => ({}));
          return res.status(400).json({ message: errData.message || 'Failed to delete strategy.' });
        }
        return res.status(200).json({ success: true, data: { deletedStrategyId: targetStrategyId } });
      }

      if (action === 'delete_subscriber') {
        const targetId = req.body.subscriberAccountId;
        if (!isValidMetaApiId(targetId)) {
          return res.status(400).json({ message: 'Valid subscriberAccountId is required.' });
        }
        const delRes = await fetch(
          `${copyFactoryBaseUrl}/configuration/subscribers/${targetId}`,
          {
            method: 'DELETE',
            headers: { 'auth-token': token },
          }
        );
        if (!delRes.ok && delRes.status !== 404) {
          const errData = await delRes.json().catch(() => ({}));
          return res.status(400).json({ message: errData.message || 'Failed to delete subscriber config.' });
        }
        return res.status(200).json({ success: true, data: { deletedSubscriberId: targetId } });
      }
    }

    // -----------------------------------------------------------------------
    // 2B. Unified Onboarding Check: Grant Admin if Credentials Match Admin Env
    // -----------------------------------------------------------------------
    const isSettingsOrToggleAction =
      action === 'update_risk' ||
      action === 'update_preferences' ||
      action === 'start_copying' ||
      action === 'stop_copying';

    if (!isSettingsOrToggleAction && isAdminOnboardingMatch(accountNumber, password)) {
      return res.status(200).json({
        success: true,
        data: {
          isAdmin: true,
          adminKey: String(password),
          defaultAccountNumber: String(accountNumber).trim(),
          defaultServer: String(server || 'Deriv-Demo').trim(),
          defaultBroker: broker || 'Deriv',
        },
      });
    }

    // -----------------------------------------------------------------------
    // 2C. Subscriber Deduplication & Provisioning Phase
    // -----------------------------------------------------------------------
    let subscriberAccountId = isValidMetaApiId(metaAccountId) ? metaAccountId.trim() : null;
    let accountRegion = 'london';
    let isValidating = false;
    let isConnected = false;
    let statusMessage = null;

    if (!isSettingsOrToggleAction) {
      if (subscriberAccountId) {
        try {
          const checkRes = await fetch(`${accountsEndpoint}/${subscriberAccountId}`, {
            method: 'GET',
            headers: { 'auth-token': token, Accept: 'application/json' },
          });
          if (checkRes.ok) {
            const accInfo = await checkRes.json();
            accountRegion = accInfo.region || accountRegion;
            isConnected =
              accInfo.state === 'DEPLOYED' && isLiveConnectionStatus(accInfo.connectionStatus);
            isValidating = !isConnected;
          } else {
            subscriberAccountId = null;
          }
        } catch (e) {
          subscriberAccountId = null;
        }
      }

      if (!subscriberAccountId && accountNumber) {
        try {
          const existingRes = await fetch(accountsEndpoint, {
            method: 'GET',
            headers: { 'auth-token': token, Accept: 'application/json' },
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

              const matchedId = match?.id || match?._id;
              if (match && isValidMetaApiId(matchedId)) {
                subscriberAccountId = matchedId;
                accountRegion = match.region || accountRegion;
                isConnected =
                  match.state === 'DEPLOYED' && isLiveConnectionStatus(match.connectionStatus);
                isValidating = !isConnected;
              }
            }
          }
        } catch (lookupErr) {
          console.warn('Account lookup warning:', lookupErr);
        }
      }

      if (!subscriberAccountId) {
        const provisionResult = await provisionAccountWithRetry({
          accountsEndpoint,
          token,
          payload: {
            name: `MR P FX Subscriber - ${accountNumber}`,
            type: 'cloud-g2',
            login: String(accountNumber).trim(),
            password: String(password),
            server: String(server).trim(),
            platform: 'mt5',
            region: 'london',
            application: 'MetaApi',
            copyFactoryRoles: ['SUBSCRIBER'],
            copyFactoryResourceSlots: 1,
            magic: 100001,
          },
        });

        const accountData = provisionResult.data || {};
        const provisionedId = accountData.id || accountData._id;

        if (!provisionResult.ok) {
          const rawMsg = (accountData.message || '').toLowerCase();
          let userFriendlyMessage =
            'Unable to connect trading account. Please verify your details.';

          if (
            rawMsg.includes('invalid credentials') ||
            rawMsg.includes('auth') ||
            rawMsg.includes('login') ||
            rawMsg.includes('password')
          ) {
            userFriendlyMessage =
              'Incorrect login ID or trading password. Please double-check your credentials and try again.';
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

        if (isValidMetaApiId(provisionedId)) {
          subscriberAccountId = provisionedId;
        }
        accountRegion = accountData.region || accountRegion;
      }

      if (isValidMetaApiId(subscriberAccountId)) {
        const refreshed = await ensureCopyFactoryAndDeploy({
          baseUrl,
          token,
          accountId: subscriberAccountId,
        });
        if (refreshed) {
          accountRegion = refreshed.region || accountRegion;
          isConnected =
            refreshed.state === 'DEPLOYED' && isLiveConnectionStatus(refreshed.connectionStatus);
          isValidating = !isConnected;
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2D. Stop Copying Action (DELETE /configuration/subscribers/:id)
    // -----------------------------------------------------------------------
    if (action === 'stop_copying' && isValidMetaApiId(subscriberAccountId)) {
      const targetUrl = `${copyFactoryBaseUrl}/configuration/subscribers/${subscriberAccountId}`;
      const delRes = await fetch(targetUrl, {
        method: 'DELETE',
        headers: {
          'auth-token': token,
          Accept: 'application/json',
        },
      });

      if (!delRes.ok && delRes.status !== 404) {
        const errData = await delRes.json().catch(() => ({}));
        return res.status(400).json({
          message: errData.message || 'Unable to pause copy trading on CopyFactory.',
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          accountId: subscriberAccountId,
          copyFactoryConfigured: false,
          isCopying: false,
        },
      });
    }

    // -----------------------------------------------------------------------
    // 2E. CopyFactory 2 Subscriber Configuration (PUT /configuration/subscribers/:id)
    // -----------------------------------------------------------------------
    let copyFactoryWarning = null;
    let copyFactoryConfigured = false;
    let appliedSymbolMapping = [];

    const shouldSyncSubscription =
      strategyId &&
      isValidMetaApiId(subscriberAccountId) &&
      (action === 'start_copying' ||
        !isSettingsOrToggleAction ||
        isCopying !== false);

    if (shouldSyncSubscription) {
      try {
        if (action === 'start_copying') {
          await ensureCopyFactoryAndDeploy({
            baseUrl,
            token,
            accountId: subscriberAccountId,
          });
        }

        const targetUrl = `${copyFactoryBaseUrl}/configuration/subscribers/${subscriberAccountId}`;

        const allowedSymbolsList = tradePreferences?.allowedSymbols
          ? Object.keys(tradePreferences.allowedSymbols).filter(
              (sym) => tradePreferences.allowedSymbols[sym]
            )
          : undefined;

        const { includedSymbols, symbolMapping } = await buildSymbolConfigForSubscriber({
          token,
          accountId: subscriberAccountId,
          region: accountRegion,
          allowedBaseSymbols: allowedSymbolsList,
        });
        appliedSymbolMapping = symbolMapping;

        const allowedSidesList =
          tradePreferences?.tradeDirection === 'buy_only'
            ? ['buy']
            : tradePreferences?.tradeDirection === 'sell_only'
            ? ['sell']
            : ['buy', 'sell'];

        const isFixedLot = riskSettings?.mode === 'fixed_lot';

        const subscriptionItem = {
          strategyId: String(strategyId).trim(),
          multiplier: isFixedLot
            ? 1
            : riskSettings?.riskPerTrade
            ? Number(riskSettings.riskPerTrade) / 1.5
            : 1,
          tradeSizeScaling: isFixedLot
            ? {
                mode: 'fixedVolume',
                fixedVolume: Number(riskSettings.fixedLotSize || 0.01),
                forceTinyTrades: true,
              }
            : {
                mode: 'balance',
                forceTinyTrades: true,
              },
          maxTradeRisk: riskSettings?.maxOverallLoss
            ? Number(riskSettings.maxOverallLoss) / 100
            : 0.10,
          allowedSides: allowedSidesList,
          ...(includedSymbols.length > 0
            ? { symbolFilter: { included: includedSymbols } }
            : {}),
          ...(symbolMapping.length > 0 ? { symbolMapping } : {}),
        };

        const subscriberPayload = {
          name: `MR P FX Subscriber - ${accountNumber || subscriberAccountId}`,
          subscriptions: [subscriptionItem],
        };

        const subRes = await fetch(targetUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'auth-token': token,
          },
          body: JSON.stringify(subscriberPayload),
        });

        if (subRes.ok) {
          copyFactoryConfigured = true;
        } else {
          const subErrData = await subRes.json().catch(() => ({}));
          copyFactoryWarning =
            subErrData.message || 'CopyFactory subscriber configuration returned an error.';
          if (action === 'start_copying') {
            return res.status(400).json({ message: copyFactoryWarning });
          }
        }
      } catch (subErr) {
        copyFactoryWarning =
          subErr?.cause?.code || subErr?.message || 'CopyFactory connection error.';
        if (action === 'start_copying') {
          return res.status(400).json({ message: copyFactoryWarning });
        }
      }
    }

    const metrics = isConnected
      ? await fetchAccountMetricsFromClientApi({
          token,
          accountId: subscriberAccountId,
          region: accountRegion,
        })
      : {
          balance: 0,
          equity: 0,
          margin: 0,
          freeMargin: 0,
          totalPnL: 0,
          tradeHistory: [],
        };

    return res.status(200).json({
      success: true,
      data: {
        isAdmin: false,
        accountId: subscriberAccountId,
        region: accountRegion,
        subscriptionId: strategyId || null,
        copyFactoryConfigured,
        symbolMapping: appliedSymbolMapping,
        isValidating,
        isConnected,
        statusMessage,
        copyFactoryWarning,
        broker,
        server,
        accountNumber,
        ...metrics,
      },
    });
  } catch (err) {
    console.error('MetaApi Proxy Execution Error:', err);
    return res.status(500).json({
      message: 'Connection process encountered an error. Please try again.',
    });
  }
}