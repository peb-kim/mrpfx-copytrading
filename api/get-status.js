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
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const supabase = getSupabaseAdmin();
    const accountId = req.query?.accountId || req.query?.metaAccountId;
    const accountNumber = req.query?.accountNumber;

    const { data: master, error: masterError } = await supabase
      .from("master_account")
      .select(
        "id, label, login, server, status, balance, equity, margin, free_margin, total_pnl, last_error, last_heartbeat, updated_at"
      )
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (masterError) {
      return res.status(500).json({ error: masterError.message });
    }

    let subQuery = supabase
      .from("subscriber_accounts")
      .select(
        "id, user_id, label, login, server, is_copying, risk_mode, risk_value, symbol_map, terminal_slot, status, balance, equity, last_error, last_heartbeat, updated_at"
      )
      .order("created_at", { ascending: false });

    if (accountId) {
      subQuery = subQuery.eq("id", accountId);
    } else if (accountNumber) {
      subQuery = subQuery.eq("login", String(accountNumber).trim());
    }

    const { data: subscribers, error: subError } = await subQuery;
    if (subError) {
      return res.status(500).json({ error: subError.message });
    }

    const { data: events, error: eventsError } = await supabase
      .from("trade_events")
      .select(
        "id, subscriber_id, account_role, master_ticket, symbol, mapped_symbol, side, volume, open_price, close_price, profit, action, detail, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(200);

    if (eventsError) {
      return res.status(500).json({ error: eventsError.message });
    }

    return res.status(200).json({
      master: master || null,
      subscribers: subscribers || [],
      events: events || [],
    });
  } catch (err) {
    console.error("get-status error:", err);
    return res.status(500).json({ error: err?.message || "Failed to load status." });
  }
}