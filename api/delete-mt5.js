export default async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' });
    }
  
    const { accountNumber } = req.body;
    const token = process.env.META_API_TOKEN;
  
    if (!token) {
      return res.status(500).json({ message: 'Server missing MetaApi token' });
    }
  
    try {
      // First, list accounts to find the accountId matching this login number
      const listResponse = await fetch('https://api-client.metaapi.cloud/provisioning/v1/accounts', {
        headers: { 'auth-token': token },
      });
  
      if (!listResponse.ok) {
        return res.status(500).json({ message: 'Failed to fetch accounts from MetaApi.' });
      }
  
      const accounts = await listResponse.json();
      const targetAccount = accounts.find((acc) => String(acc.login) === String(accountNumber));
  
      if (!targetAccount) {
        // If already deleted or not found, return success so frontend disconnects cleanly
        return res.status(200).json({ success: true, message: 'Account already removed.' });
      }
  
      // Delete/Undeploy the account on MetaApi
      const deleteResponse = await fetch(`https://api-client.metaapi.cloud/provisioning/v1/accounts/${targetAccount.id}`, {
        method: 'DELETE',
        headers: { 'auth-token': token },
      });
  
      if (!deleteResponse.ok && deleteResponse.status !== 404) {
        return res.status(500).json({ message: 'Failed to delete account on MetaApi.' });
      }
  
      return res.status(200).json({ success: true });
    } catch (err) {
      return res.status(500).json({ message: 'Error communicating with MetaApi.' });
    }
  }