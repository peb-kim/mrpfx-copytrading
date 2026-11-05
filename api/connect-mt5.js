export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }
  
    const { broker, server, accountNumber, password } = req.body;
    const token = process.env.META_API_TOKEN;
  
    if (!token) {
      return res.status(500).json({ message: 'Server missing MetaApi token' });
    }
  
    try {
      // 1. Provision / connect account on MetaApi
      const provisionRes = await fetch('https://api-client.metaapi.cloud/provisioning/v1/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify({
          name: `MR P FX - ${accountNumber}`,
          type: 'cloud',
          login: accountNumber,
          password: password,
          server: server,
          platform: 'mt5',
          application: 'MR P FX Copy Platform',
          magic: 100001,
        }),
      });
  
      const provisionData = await provisionRes.json();
  
      if (!provisionRes.ok) {
        return res.status(provisionRes.status).json({
          message: provisionData.message || 'MetaTrader connection failed. Check your login credentials or server name.',
        });
      }
  
      const accountId = provisionData.id;
  
      // 2. Fetch initial account state & balance details from MetaApi
      let accountState = {
        balance: 0,
        equity: 0,
        margin: 0,
        freeMargin: 0,
        totalPnL: 0
      };
  
      try {
        const stateRes = await fetch(`https://api-client.metaapi.cloud/provisioning/v1/accounts/${accountId}`, {
          headers: { 'auth-token': token }
        });
        if (stateRes.ok) {
          const stateData = await stateRes.json();
          // Extract real figures if deployed instantly, otherwise fallback to initial balance
          accountState = {
            balance: stateData.balance || 0,
            equity: stateData.equity || stateData.balance || 0,
            margin: stateData.margin || 0,
            freeMargin: stateData.freeMargin || stateData.balance || 0,
            totalPnL: (stateData.equity && stateData.balance) ? (stateData.equity - stateData.balance) : 0
          };
        }
      } catch (e) {
        console.warn('MetaApi metrics pending deployment sync');
      }
  
      return res.status(200).json({
        success: true,
        accountId: accountId,
        broker: broker,
        server: server,
        accountNumber: accountNumber,
        ...accountState
      });
  
    } catch (err) {
      return res.status(500).json({ message: 'Unable to connect to MetaApi server.' });
    }
  }