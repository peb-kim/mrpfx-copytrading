import { encryptSecret } from "./_lib/crypto.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";

function getExpectedAdminConfig() {
  const adminLogin = String(process.env.ADMIN_LOGIN_ID || "5565").trim();
  const adminPassword = String(process.env.ADMIN_ACCESS_PASSWORD || "550003").trim();
  const adminSessionKey = String(
    process.env.ADMIN_SESSION_KEY || process.env.ADMIN_ACCESS_PASSWORD || "550003"
  ).trim();

  return { adminLogin, adminPassword, adminSessionKey };
}

function checkAdminAuth(req) {
  const { adminSessionKey, adminPassword } = getExpectedAdminConfig();
  const provided = String(req.headers["x-admin-key"] || "").trim();
  if (!provided) return false;
  return provided === adminSessionKey || provided === adminPassword;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  try {
    const body = req.body || {};
    const { action } = body;

    // 1. Admin Login Check (executes FIRST, independent of Supabase)
    const { adminLogin, adminPassword, adminSessionKey } = getExpectedAdminConfig();
    const submittedLogin = String(body.accountNumber || body.login || "").trim();
    const submittedPassword = String(body.password || "").trim();

    if (!action && submittedLogin === adminLogin && submittedPassword === adminPassword) {
      return res.status(200).json({
        success: true,
        data: {
          isAdmin: true,
          adminKey: adminSessionKey,
          defaultAccountNumber: "",
          defaultServer: String(body.server || "Deriv-Demo").trim(),
          defaultBroker: String(body.broker || "Deriv").trim(),
        },
      });
    }

    const supabase = getSupabaseAdmin();

    // 2. Admin Overview (Master metrics, Master trade history, Connected Subscribers)
    if (action === "admin_overview") {
      if (!checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const { data: master, error: masterErr } = await supabase
        .from("master_account")
        .select(
          "id, label, login, server, status, balance, equity, margin, free_margin, total_pnl, last_error, last_heartbeat, updated_at"
        )
        .limit(1)
        .maybeSingle();

      if (masterErr) {
        return res.status(500).json({ success: false, message: masterErr.message });
      }

      const { data: subs, error: subsErr } = await supabase
        .from("subscriber_accounts")
        .select(
          "id, label, login, server, is_copying, risk_mode, risk_value, terminal_slot, status, balance, equity, last_error, last_heartbeat, updated_at"
        )
        .order("created_at", { ascending: false });

      if (subsErr) {
        return res.status(500).json({ success: false, message: subsErr.message });
      }

      const { data: masterEvents, error: eventsErr } = await supabase
        .from("trade_events")
        .select(
          "id, master_ticket, symbol, mapped_symbol, side, volume, open_price, close_price, profit, action, detail, created_at"
        )
        .or("account_role.eq.master,subscriber_id.is.null")
        .order("created_at", { ascending: false })
        .limit(500);

      if (eventsErr) {
        return res.status(500).json({ success: false, message: eventsErr.message });
      }

      const accounts = [];
      if (master) {
        accounts.push({
          _id: master.id,
          id: master.id,
          name: master.label || `Master (${master.login})`,
          login: master.login,
          server: master.server,
          balance: Number(master.balance || 0),
          equity: Number(master.equity || 0),
          margin: Number(master.margin || 0),
          freeMargin: Number(master.free_margin || master.equity || 0),
          totalPnL: Number(master.total_pnl || 0),
          copyFactoryRoles: ["PROVIDER"],
          state: master.status === "STOPPED" ? "UNDEPLOYED" : "DEPLOYED",
          connectionStatus: master.status,
          lastHeartbeat: master.last_heartbeat,
        });
      }

      for (const s of subs || []) {
        accounts.push({
          _id: s.id,
          id: s.id,
          name: s.label || `Subscriber (${s.login})`,
          login: s.login,
          server: s.server,
          isCopying: Boolean(s.is_copying),
          riskMode: s.risk_mode,
          riskValue: Number(s.risk_value || 0),
          balance: Number(s.balance || 0),
          equity: Number(s.equity || 0),
          copyFactoryRoles: ["SUBSCRIBER"],
          state: s.status === "STOPPED" ? "UNDEPLOYED" : "DEPLOYED",
          connectionStatus: s.status,
          lastHeartbeat: s.last_heartbeat,
        });
      }

      const masterTrades = (masterEvents || []).map((ev) => ({
        id: ev.master_ticket || ev.id,
        ticket: ev.master_ticket || ev.id,
        symbol: ev.symbol,
        type: ev.side,
        lots: Number(ev.volume || 0),
        openPrice: Number(ev.open_price || 0),
        closePrice: ev.close_price != null ? Number(ev.close_price) : null,
        profit: Number(ev.profit || 0),
        action: ev.action,
        timestamp: ev.created_at,
      }));

      return res.status(200).json({
        success: true,
        data: {
          master: master
            ? {
                id: master.id,
                label: master.label || "Master Provider",
                login: master.login,
                server: master.server,
                status: master.status,
                balance: Number(master.balance || 0),
                equity: Number(master.equity || 0),
                margin: Number(master.margin || 0),
                freeMargin: Number(master.free_margin || master.equity || 0),
                totalPnL: Number(master.total_pnl || 0),
                lastHeartbeat: master.last_heartbeat,
                lastError: master.last_error,
              }
            : null,
          accounts,
          masterTrades,
        },
      });
    }

    // 3. Admin Add / Update Master Account
    if (action === "setup_master" || body.role === "master") {
      if (action === "setup_master" && !checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const login = String(body.accountNumber || body.login || "").trim();
      const password = String(body.password || "");
      const server = String(body.server || "").trim();
      const label = String(body.strategyName || body.label || "MR P FX Master").trim();

      if (!login || !password || !server) {
        return res
          .status(400)
          .json({ success: false, message: "Master login, password, and server are required." });
      }

      const encrypted_password = encryptSecret(password);
      const { data: existing } = await supabase
        .from("master_account")
        .select("id")
        .limit(1)
        .maybeSingle();

      const payload = {
        label,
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
            .select("id, label, login, server, status")
            .single()
        : await supabase
            .from("master_account")
            .insert(payload)
            .select("id, label, login, server, status")
            .single();

      if (error) {
        return res.status(500).json({ success: false, message: error.message });
      }

      return res.status(200).json({
        success: true,
        data: {
          masterAccountId: data.id,
          connectionStatus: data.status,
          account: data,
        },
      });
    }

    // 4. Admin Remove Master or Subscriber Account
    if (action === "delete_account" || action === "delete_subscriber" || action === "delete_strategy") {
      if (!checkAdminAuth(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin session." });
      }

      const targetId = body.accountId || body.subscriberAccountId;
      if (action === "delete_strategy") {
        await supabase
          .from("master_account")
          .delete()
          .neq("id", "00000000-0000-0000-0000-000000000000");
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