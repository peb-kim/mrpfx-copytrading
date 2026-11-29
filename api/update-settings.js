import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";

export default async function handler(req, res) {
  if (req.method !== "PATCH" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const {
      id,
      isCopying,
      is_copying,
      riskMode,
      risk_mode,
      riskValue,
      risk_value,
      symbolMap,
      symbol_map,
      label,
    } = req.body || {};

    if (!id) {
      return res.status(400).json({ error: "Subscriber account id is required" });
    }

    const updates = {};
    const resolvedCopying = isCopying ?? is_copying;
    const resolvedRiskMode = riskMode ?? risk_mode;
    const resolvedRiskValue = riskValue ?? risk_value;
    const resolvedSymbolMap = symbolMap ?? symbol_map;

    if (typeof resolvedCopying === "boolean") {
      updates.is_copying = resolvedCopying;
    }
    if (typeof resolvedRiskMode === "string" && resolvedRiskMode.trim()) {
      updates.risk_mode = resolvedRiskMode.trim();
    }
    if (resolvedRiskValue !== undefined && !Number.isNaN(Number(resolvedRiskValue))) {
      updates.risk_value = Number(resolvedRiskValue);
    }
    if (typeof resolvedSymbolMap === "object" && resolvedSymbolMap !== null) {
      updates.symbol_map = resolvedSymbolMap;
    }
    if (typeof label === "string") {
      updates.label = label.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid settings fields provided" });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("subscriber_accounts")
      .update(updates)
      .eq("id", id)
      .select(
        "id, user_id, label, login, server, is_copying, risk_mode, risk_value, symbol_map, terminal_slot, status, balance, equity, last_error, updated_at"
      )
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.status(200).json({ account: data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}