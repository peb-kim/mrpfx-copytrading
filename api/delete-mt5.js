export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }
  
    const { accountNumber, accountId } = req.body || {};
    const token = process.env.META_API_TOKEN;
    const baseUrl = process.env.META_API_URL || 'https://api-client.metaapi.cloud';
  
    if (!token) {
      return res.status(500).json({ message: 'Server missing MetaApi token in Vercel environment' });
    }
  
    try {
      // If accountId is provided, delete directly; otherwise search account list by accountNumber
      let idToDelete = accountId;
  
      if (!idToDelete && accountNumber) {
        const listRes = await fetch(`${baseUrl}/provisioning/v1/accounts`, {
          headers: { 'auth-token': token }
        });
        if (listRes.ok) {
          const accounts = await listRes.json();
          const match = accounts.find((acc) => String(acc.login) === String(accountNumber));
          if (match) idToDelete = match.id;
        }
      }
  
      if (idToDelete) {
        await fetch(`${baseUrl}/provisioning/v1/accounts/${idToDelete}`, {
          method: 'DELETE',
          headers: { 'auth-token': token }
        });
      }
  
      return res.status(200).json({
        success: true,
        message: 'Account disconnected cleanly.'
      });
  
    } catch (err) {
      console.error('MetaApi Delete Error:', err);
      return res.status(500).json({ message: 'Unable to disconnect account.' });
    }
  }