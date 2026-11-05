export async function connectMT5Account(credentials) {
    const { broker, server, accountNumber, password } = credentials;
  
    try {
      const endpoint = import.meta.env.VITE_BACKEND_ENDPOINT || '/api/connect-mt5';
  
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          broker,
          server,
          accountNumber,
          password
        })
      });
  
      const data = await response.json();
  
      if (!response.ok) {
        return {
          success: false,
          message: data.message || 'Connection failed. Please check your account details.'
        };
      }
  
      return {
        success: true,
        data: data
      };
  
    } catch (error) {
      return {
        success: false,
        message: 'Network error. Could not reach connection server.'
      };
    }
  }