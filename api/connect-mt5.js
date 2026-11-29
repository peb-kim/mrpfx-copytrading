import { encryptSecret } from "./_lib/crypto.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";

function checkAdminAuth(req) {
  const expectedKey = process.env.ADMIN_SESSION_KEY || process.env.ADMIN_ACCESS_PASSWORD;
  if (!expectedKey) return false;
  const provided = req.headers["x-admin-key"];
  return Boolean(provided && provided === expectedKey);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body || {};
    const { action } = body;
    const supabase = getSupabaseAdmin();

    // 1. Unified Onboarding Admin Login Check
    const adminPassword = process.env.ADMIN_ACCESS_PASSWORD;
    if (
      !action &&
      adminPassword &&
      String(body.password || "").trim() === String(adminPassword).trim()
    ) {
      const adminKey = process.env.ADMIN_SESSION_KEY || adminPassword;
      return res.status(200).json({
        success: true,
        data: {
          isAdmin: true,
          adminKey,
          defaultAccountNumber: body.accountNumber || "",
          defaultServer: body.server || "Deriv-Demo",
          defaultBroker: body.broker || "Deriv",
        },
      });
    }

    // 2. Admin Dashboard Overview
    if (action === "admin_overview") {
      if (!checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const { data: master } = await supabase
        .from("master_account")
        .select("*")
        .limit(1)
        .maybeSingle();

      const { data: subs } = await supabase
        .from("subscriber_accounts")
        .select("*")
        .order("created_at", { ascending: false });

      const accounts = [];
      if (master) {
        accounts.push({
          _id: master.id,
          id: master.id,
          name: `Master (${master.login})`,
          login: master.login,
          server: master.server,
          copyFactoryRoles: ["PROVIDER"],
          state: master.status === "STOPPED" ? "UNDEPLOYED" : "DEPLOYED",
          connectionStatus: master.status,
        });
      }
      for (const s of subs || []) {
        accounts.push({
          _id: s.id,
          id: s.id,
          name: s.label || `Subscriber (${s.login})`,
          login: s.login,
          server: s.server,
          copyFactoryRoles: ["SUBSCRIBER"],
          state: s.status === "STOPPED" ? "UNDEPLOYED" : "DEPLOYED",
          connectionStatus: s.status,
        });
      }

      const strategies = master
        ? [
            {
              _id: "MRPFX-VPS",
              id: "MRPFX-VPS",
              name: "MR P FX Master Strategy (VPS)",
              accountId: master.id,
            },
          ]
        : [];

      return res.status(200).json({ success: true, data: { accounts, strategies } });
    }

    // 3. Admin Setup Master Account
    if (action === "setup_master" || body.role === "master") {
      if (action === "setup_master" && !checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const login = String(body.accountNumber || body.login || "").trim();
      const password = String(body.password || "");
      const server = String(body.server || "").trim();

      if (!login || !password || !server) {
        return res.status(400).json({ success: false, message: "Login, password, and server are required." });
      }

      const encrypted_password = encryptSecret(password);
      const { data: existing } = await supabase
        .from("master_account")
        .select("id")
        .limit(1)
        .maybeSingle();

      const payload = {
        login,
        encrypted_password,
        server,
        status: "CONNECTING",
        last_error: null,
      };

      const { data, error } = existing?.id
        ? await supabase
            .from("master_account")
            .update(payload)
            .eq("id", existing.id)
            .select("id, login, server, status")
            .single()
        : await supabase
            .from("master_account")
            .insert(payload)
            .select("id, login, server, status")
            .single();

      if (error) {
        return res.status(500).json({ success: false, message: error.message });
      }

      return res.status(200).json({
        success: true,
        data: {
          masterAccountId: data.id,
          strategyId: body.strategyId || "MRPFX-VPS",
          connectionStatus: data.status,
          account: data,
        },
      });
    }

    // 4. Admin Delete Account / Subscriber
    if (action === "delete_account" || action === "delete_subscriber" || action === "delete_strategy") {
      if (!checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const targetId = body.accountId || body.subscriberAccountId;
      if (action === "delete_strategy") {
        await supabase.from("master_account").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        return res.status(200).json({ success: true });
      }

      if (targetId) {
        await supabase.from("master_account").delete().eq("id", targetId);
        await supabase.from("subscriber_accounts").delete().eq("id", targetId);
      }

      return res.status(200).json({ success: true });
    }

    // 5. Subscriber Onboarding Connect
    const login = String(body.accountNumber || body.login || "").trim();
    const password = String(body.password || "");
    const server = String(body.server || "").trim();
    const broker = String(body.broker || "").trim();

    if (!login || !password || !server) {
      return res
        .status(400)
        .json({ success: false, message: "login, password, and server are required" });
    }

    const encrypted_password = encryptSecret(password);
    const riskSettings = body.riskSettings || {};
    const tradePreferences = body.tradePreferences || {};
    const riskMode = riskSettings.mode || "equity_percent";
    const riskValue =
      riskMode === "fixed_lot"
        ? Number(riskSettings.fixedLotSize || 0.1)
        : Number(riskSettings.riskPerTrade || 1.5);

    const symbolMap = {
      allowedSymbols: tradePreferences.allowedSymbols || {
        XAUUSD: true,
        US30: true,
        USTEC: true,
        BTCUSD: true,
      },
      tradeDirection: tradePreferences.tradeDirection || "both",
      maxDailyLoss: Number(riskSettings.maxDailyLoss || 5.0),
      maxOverallLoss: Number(riskSettings.maxOverallLoss || 10.0),
    };

    const { data, error } = await supabase
      .from("subscriber_accounts")
      .insert({
        label: broker ? `${broker} (${login})` : `${server} (${login})`,
        login,
        encrypted_password,
        server,
        is_copying: Boolean(body.isCopying),
        risk_mode: riskMode,
        risk_value: riskValue,
        symbol_map: symbolMap,
        status: "CONNECTING",
        last_error: null,
      })
      .select(
        "id, label, login, server, is_copying, risk_mode, risk_value, symbol_map, terminal_slot, status, balance, equity, last_error, updated_at"
      )
      .single();

    if (error) {
      return res.status(500).json({ success: false, message: error.message });
    }

    return res.status(201).json({
      success: true,
      data: {
        accountId: data.id,
        id: data.id,
        broker,
        server: data.server,
        accountNumber: data.login,
        balance: Number(data.balance || 0),
        equity: Number(data.equity || 0),
        margin: 0,
        freeMargin: Number(data.equity || 0),
        totalPnL: 0,
        isConnected: data.status === "CONNECTED",
        isValidating: data.status === "CONNECTING",
        account: data,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}