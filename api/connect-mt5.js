export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }
  
    const { broker, server, accountNumber, password } = req.body || {};
    const token = process.env.META_API_TOKEN;
    
    // Use the official MetaApi provisioning domain, or allow an override via environment variables
    const baseUrl = process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
  
    if (!token) {
      return res.status(500).json({ 
        message: 'Server configuration error: META_API_TOKEN is missing in Vercel environment variables.' 
      });
    }
  
    try {
      const url = `${baseUrl.replace(/\/$/, '')}/users/current/accounts`;
      
      const apiRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify({
          name: `MR P FX - ${accountNumber}`,
          type: 'cloud',
          login: String(accountNumber),
          password: String(password),
          server: String(server),
          platform: 'mt5',
          application: 'MR P FX Copy Platform',
          magic: 100001,
        }),
      });
  
      const responseData = await apiRes.json();
  
      if (!apiRes.ok) {
        return res.status(apiRes.status).json({
          message: responseData.message || 'MetaTrader connection failed. Please check your login credentials or server name.'
        });
      }
  
      return res.status(200).json({
        success: true,
        data: {
          accountId: responseData.id,
          broker,
          server,
          accountNumber,
          balance: responseData.balance || 0,
          equity: responseData.equity || 0,
          margin: responseData.margin || 0,
          freeMargin: responseData.freeMargin || 0,
          totalPnL: 0,
        }
      });
  
    } catch (err) {
      console.error('MetaApi Provisioning Error:', err);
      return res.status(502).json({ 
        message: `Network failure connecting to MetaApi server: ${err.message || 'fetch failed'}` 
      });
    }
  }