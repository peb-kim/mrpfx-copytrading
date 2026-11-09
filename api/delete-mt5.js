export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const { accountNumber, accountId } = req.body || {};
  const token = process.env.META_API_TOKEN;
  const baseUrl = process.env.META_API_URL || 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';

  if (!token) {
    return res.status(500).json({ message: 'Server missing MetaApi token in Vercel environment' });
  }

  try {
    let idToDelete = accountId;

    // Search account list by accountNumber if accountId is missing
    if (!idToDelete && accountNumber) {
      const accountsUrl = `${baseUrl.replace(/\/$/, '')}/users/current/accounts`;
      const listRes = await fetch(accountsUrl, {
        headers: { 'auth-token': token }
      });

      if (listRes.ok) {
        const accounts = await listRes.json();
        if (Array.isArray(accounts)) {
          const match = accounts.find((acc) => String(acc.login).trim() === String(accountNumber).trim());
          if (match) idToDelete = match.id;
        }
      }
    }

    if (idToDelete) {
      const deleteUrl = `${baseUrl.replace(/\/$/, '')}/users/current/accounts/${idToDelete}`;
      await fetch(deleteUrl, {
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