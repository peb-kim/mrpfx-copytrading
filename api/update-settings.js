import { createClient } from "@supabase/supabase-js";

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

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed." });
  }

  try {
    const body = req.body || {};
    const accountId = body.accountId || body.metaAccountId;
    const accountNumber = body.accountNumber;

    if (!accountId && !accountNumber) {
      return res.status(400).json({ success: false, message: "Account identifier is required." });
    }

    const supabase = getSupabaseAdmin();

    let lookupQuery = supabase
      .from("subscriber_accounts")
      .select("id, is_copying, risk_mode, risk_value, symbol_map");

    lookupQuery = accountId
      ? lookupQuery.eq("id", accountId)
      : lookupQuery.eq("login", String(accountNumber).trim());

    const { data: existing, error: lookupError } = await lookupQuery.maybeSingle();
    if (lookupError) {
      return res.status(500).json({ success: false, message: lookupError.message });
    }
    if (!existing) {
      return res.status(404).json({ success: false, message: "Subscriber account not found." });
    }

    const patch = {};

    if (body.action === "start_copying") {
      patch.is_copying = true;
    } else if (body.action === "stop_copying") {
      patch.is_copying = false;
    } else if (typeof body.isCopying === "boolean") {
      patch.is_copying = body.isCopying;
    }

    if (body.riskSettings) {
      const mode = body.riskSettings.mode || existing.risk_mode || "equity_percent";
      patch.risk_mode = mode;
      patch.risk_value =
        mode === "fixed_lot"
          ? Number(body.riskSettings.fixedLotSize ?? existing.risk_value ?? 0.1)
          : Number(body.riskSettings.riskPerTrade ?? existing.risk_value ?? 1.5);
    }

    const currentSymbolMap =
      existing.symbol_map && typeof existing.symbol_map === "object"
        ? existing.symbol_map
        : {};

    const nextSymbolMap = {
      ...currentSymbolMap,
      ...(body.riskSettings?.maxDailyLoss != null
        ? { maxDailyLoss: Number(body.riskSettings.maxDailyLoss) }
        : {}),
      ...(body.riskSettings?.maxOverallLoss != null
        ? { maxOverallLoss: Number(body.riskSettings.maxOverallLoss) }
        : {}),
      ...(body.tradePreferences?.allowedSymbols
        ? { allowedSymbols: body.tradePreferences.allowedSymbols }
        : {}),
      ...(body.tradePreferences?.tradeDirection
        ? { tradeDirection: body.tradePreferences.tradeDirection }
        : {}),
    };

    patch.symbol_map = nextSymbolMap;

    const { data: updated, error: updateError } = await supabase
      .from("subscriber_accounts")
      .update(patch)
      .eq("id", existing.id)
      .select("id, login, is_copying, risk_mode, risk_value, symbol_map, status, updated_at")
      .single();

    if (updateError) {
      return res.status(500).json({ success: false, message: updateError.message });
    }

    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    console.error("update-settings error:", err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || "Failed to update settings." });
  }
}