import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

function encryptSecret(plainText) {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || String(secret).length < 16) {
    throw new Error("Missing ENCRYPTION_SECRET environment variable (16+ chars required).");
  }
  const key = crypto.createHash("sha256").update(String(secret)).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAdminConfig() {
  const login = String(process.env.ADMIN_LOGIN || process.env.ADMIN_LOGIN_ID || "5565").trim();
  const password = String(
    process.env.ADMIN_ACCESS_KEY || process.env.ADMIN_ACCESS_PASSWORD || "550003"
  ).trim();
  const sessionKey = String(
    process.env.ADMIN_SESSION_KEY || process.env.ADMIN_ACCESS_KEY || "550003"
  ).trim();
  return { login, password, sessionKey };
}

function isAdminAuthorized(req) {
  const { password, sessionKey } = getAdminConfig();
  const provided = String(
    req.headers["x-admin-key"] || req.body?.adminKey || req.query?.adminKey || ""
  ).trim();
  if (!provided) return false;
  return provided === sessionKey || provided === password;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed." });
  }

  try {
    const body = req.body || {};
    const { action } = body;

    // 1. Unified Admin Login Check
    const { login: expectedLogin, password: expectedPassword, sessionKey } = getAdminConfig();
    const submittedLogin = String(body.accountNumber || body.login || "").trim();
    const submittedPassword = String(body.password || "").trim();

    if (!action && submittedLogin === expectedLogin && submittedPassword === expectedPassword) {
      return res.status(200).json({
        success: true,
        data: {
          isAdmin: true,
          adminKey: sessionKey,
          defaultAccountNumber: "",
          defaultServer: String(body.server || "Deriv-Demo").trim(),
          defaultBroker: String(body.broker || "Deriv").trim(),
        },
      });
    }

    const supabase = getSupabaseAdmin();

    // 2. Admin Overview
    if (action === "admin_overview") {
      if (!isAdminAuthorized(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin request." });
      }

      const { data: master, error: masterErr } = await supabase
        .from("master_account")
        .select(
          "id, label, login, server, status, balance, equity, margin, free_margin, total_pnl, last_error, last_heartbeat, updated_at"
        )
        .order("updated_at", { ascending: false })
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
        symbol: ev.mapped_symbol || ev.symbol,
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
      if (action === "setup_master" && !isAdminAuthorized(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin request." });
      }

      const cleanLogin = String(body.accountNumber || body.login || "").trim();
      const rawPassword = String(body.password || "");
      const cleanServer = String(body.server || "").trim();
      const label = String(body.strategyName || body.label || "MR P FX Master").trim();

      if (!cleanLogin || !rawPassword || !cleanServer) {
        return res
          .status(400)
          .json({ success: false, message: "Master login, password, and server are required." });
      }

      const encrypted_password = encryptSecret(rawPassword);

      const { data: existing, error: existingErr } = await supabase
        .from("master_account")
        .select("id")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingErr) {
        return res.status(500).json({ success: false, message: existingErr.message });
      }

      const payload = {
        label,
        login: cleanLogin,
        encrypted_password,
        server: cleanServer,
        status: "CONNECTING",
        last_error: null,
      };

      const { data, error } = existing?.id
        ? await supabase
            .from("master_account")
            .update(payload)
            .eq("id", existing.id)
            .select("id, label, login, server, status, balance, equity, margin, free_margin, total_pnl")
            .single()
        : await supabase
            .from("master_account")
            .insert(payload)
            .select("id, label, login, server, status, balance, equity, margin, free_margin, total_pnl")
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
      if (!isAdminAuthorized(req)) {
        return res.status(401).json({ success: false, message: "Unauthorized admin request." });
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
        await supabase.from("trade_events").delete().eq("subscriber_id", targetId);
        await supabase.from("master_account").delete().eq("id", targetId);
        await supabase.from("subscriber_accounts").delete().eq("id", targetId);
      }

      return res.status(200).json({ success: true });
    }

    // 5. Subscriber Onboarding / Reconnect (Reuse existing account & saved config)
    const cleanLogin = String(body.accountNumber || body.login || "").trim();
    const rawPassword = String(body.password || "");
    const cleanServer = String(body.server || "").trim();
    const cleanBroker = String(body.broker || "").trim();

    if (!cleanLogin || !rawPassword || !cleanServer) {
      return res
        .status(400)
        .json({ success: false, message: "Please fill in all required fields." });
    }

    const encrypted_password = encryptSecret(rawPassword);

    const { data: existingSub, error: lookupErr } = await supabase
      .from("subscriber_accounts")
      .select(
        "id, label, login, server, is_copying, risk_mode, risk_value, symbol_map, terminal_slot, status, balance, equity, last_error, last_heartbeat, updated_at"
      )
      .eq("login", cleanLogin)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupErr) {
      return res.status(500).json({ success: false, message: lookupErr.message });
    }

    let data;
    if (existingSub?.id) {
      const nextCopying =
        typeof body.isCopying === "boolean" ? body.isCopying : Boolean(existingSub.is_copying);
      const nextRiskMode = body.riskSettings?.mode || existingSub.risk_mode || "equity_percent";
      const nextRiskValue =
        body.riskSettings != null
          ? nextRiskMode === "fixed_lot"
            ? Number(body.riskSettings.fixedLotSize ?? 0.1)
            : Number(body.riskSettings.riskPerTrade ?? 1.5)
          : Number(existingSub.risk_value ?? 1.5);
      const nextSymbolMap = {
        ...(existingSub.symbol_map || {}),
        ...(body.tradePreferences?.allowedSymbols
          ? { allowedSymbols: body.tradePreferences.allowedSymbols }
          : {}),
        ...(body.tradePreferences?.tradeDirection
          ? { tradeDirection: body.tradePreferences.tradeDirection }
          : {}),
        ...(body.riskSettings?.maxDailyLoss != null
          ? { maxDailyLoss: Number(body.riskSettings.maxDailyLoss) }
          : {}),
        ...(body.riskSettings?.maxOverallLoss != null
          ? { maxOverallLoss: Number(body.riskSettings.maxOverallLoss) }
          : {}),
      };

      const heartbeatAgeMs = existingSub.last_heartbeat
        ? Date.now() - new Date(existingSub.last_heartbeat).getTime()
        : Infinity;
      const keepConnected = existingSub.status === "CONNECTED" && heartbeatAgeMs < 30000;

      const { data: updatedSub, error: updateErr } = await supabase
        .from("subscriber_accounts")
        .update({
          label: cleanBroker ? `${cleanBroker} (${cleanLogin})` : existingSub.label || `${cleanServer} (${cleanLogin})`,
          encrypted_password,
          server: cleanServer,
          is_copying: nextCopying,
          risk_mode: nextRiskMode,
          risk_value: nextRiskValue,
          symbol_map: nextSymbolMap,
          terminal_slot: existingSub.terminal_slot || null,
          status: keepConnected ? "CONNECTED" : "CONNECTING",
          last_error: null,
        })
        .eq("id", existingSub.id)
        .select(
          "id, label, login, server, is_copying, risk_mode, risk_value, symbol_map, terminal_slot, status, balance, equity, last_error, updated_at"
        )
        .single();

      if (updateErr) {
        return res.status(500).json({ success: false, message: updateErr.message });
      }
      data = updatedSub;
    } else {
      const riskSettings = body.riskSettings || {};
      const tradePreferences = body.tradePreferences || {};
      const riskMode = riskSettings.mode || "equity_percent";
      const riskValue =
        riskMode === "fixed_lot"
          ? Number(riskSettings.fixedLotSize ?? 0.1)
          : Number(riskSettings.riskPerTrade ?? 1.5);

      const symbolMap = {
        allowedSymbols: tradePreferences.allowedSymbols || {
          XAUUSD: true,
          US30: true,
          USTEC: true,
          BTCUSD: true,
        },
        tradeDirection: tradePreferences.tradeDirection || "both",
        maxDailyLoss: Number(riskSettings.maxDailyLoss ?? 5.0),
        maxOverallLoss: Number(riskSettings.maxOverallLoss ?? 10.0),
      };

      const { data: insertedSub, error: insertErr } = await supabase
        .from("subscriber_accounts")
        .insert({
          label: cleanBroker ? `${cleanBroker} (${cleanLogin})` : `${cleanServer} (${cleanLogin})`,
          login: cleanLogin,
          encrypted_password,
          server: cleanServer,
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

      if (insertErr) {
        return res.status(500).json({ success: false, message: insertErr.message });
      }
      data = insertedSub;
    }

    const balance = Number(data.balance || 0);
    const equity = Number(data.equity || 0);
    const symMap = data.symbol_map || {};

    return res.status(existingSub?.id ? 200 : 201).json({
      success: true,
      data: {
        isAdmin: false,
        accountId: data.id,
        metaAccountId: data.id,
        id: data.id,
        broker: cleanBroker,
        server: data.server,
        accountNumber: data.login,
        isCopying: Boolean(data.is_copying),
        riskSettings: {
          mode: data.risk_mode || "equity_percent",
          riskPerTrade:
            data.risk_mode === "fixed_lot" ? 1.5 : Number(data.risk_value ?? 1.5),
          fixedLotSize:
            data.risk_mode === "fixed_lot" ? Number(data.risk_value ?? 0.1) : 0.1,
          maxDailyLoss: Number(symMap.maxDailyLoss ?? 5.0),
          maxOverallLoss: Number(symMap.maxOverallLoss ?? 10.0),
        },
        tradePreferences: {
          tradeDirection: symMap.tradeDirection || "both",
          allowedSymbols: symMap.allowedSymbols || {
            XAUUSD: true,
            US30: true,
            USTEC: true,
            BTCUSD: true,
          },
        },
        balance,
        equity,
        margin: 0,
        freeMargin: equity,
        totalPnL: Number((equity - balance).toFixed(2)),
        isConnected: data.status === "CONNECTED",
        isValidating: data.status === "CONNECTING",
        statusMessage: data.status === "CONNECTED" ? null : "Validating / Deploying on VPS",
        account: data,
      },
    });
  } catch (err) {
    console.error("connect-mt5 error:", err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || "Connection error." });
  }
}
