export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }
  
    const { broker, server, accountNumber, password } = req.body;
    const token = process.env.META_API_TOKEN;
    // Fall back to default global URL if META_API_URL isn't explicitly set in Vercel
    const baseUrl = process.env.META_API_URL || 'https://api-client.metaapi.cloud';
  
    if (!token) {
      return res.status(500).json({ message: 'Server missing MetaApi token in Vercel environment' });
    }
  
    try {
      const response = await fetch(`${baseUrl}/provisioning/v1/accounts`, {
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
  
      const data = await response.json();
  
      if (!response.ok) {
        return res.status(response.status).json({
          message: data.message || 'MetaTrader connection failed. Check your login details or server name.',
        });
      }
  
      return res.status(200).json({
        success: true,
        data: {
          accountId: data.id,
          broker,
          server,
          accountNumber,
          balance: data.balance || 0,
          equity: data.equity || 0,
          margin: data.margin || 0,
          freeMargin: data.freeMargin || 0,
          totalPnL: 0,
        }
      });
  
    } catch (err) {
      console.error('MetaApi Fetch Error:', err);
      return res.status(500).json({ message: `Connection error: ${err.message || 'Unable to reach MetaApi server.'}` });
    }
  }