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

function buildSubscriberTradeHistory(rawEvents = []) {
  // Group subscriber events by master_ticket (oldest -> newest) so we know whether a trade is still OPEN or CLOSED
  const chronological = [...rawEvents].reverse();
  const byTicket = new Map();

  for (const ev of chronological) {
    const action = String(ev.action || "").toUpperCase();
    if (action === "ERROR") continue;

    const key = ev.master_ticket != null ? String(ev.master_ticket) : String(ev.id);
    const existing = byTicket.get(key) || {
      id: ev.id,
      ticket: ev.master_ticket || ev.id,
      masterTicket: ev.master_ticket || null,
      symbol: ev.mapped_symbol || ev.symbol,
      type: String(ev.side || "BUY").toUpperCase(),
      lots: Number(ev.volume || 0),
      volume: Number(ev.volume || 0),
      openPrice: Number(ev.open_price || 0),
      closePrice: ev.close_price != null ? Number(ev.close_price) : null,
      profit: Number(ev.profit || 0),
      status: "RUNNING", // 'RUNNING' | 'CLOSED'
      detail: ev.detail || "",
      timestamp: ev.created_at,
    };

    existing.id = ev.id;
    existing.symbol = ev.mapped_symbol || ev.symbol || existing.symbol;
    existing.type = String(ev.side || existing.type || "BUY").toUpperCase();
    existing.lots = Number(ev.volume ?? existing.lots ?? 0);
    existing.volume = existing.lots;
    if (ev.open_price != null && Number(ev.open_price) > 0) {
      existing.openPrice = Number(ev.open_price);
    }
    if (ev.close_price != null && Number(ev.close_price) > 0) {
      existing.closePrice = Number(ev.close_price);
    }
    if (ev.profit != null) {
      existing.profit = Number(ev.profit);
    }
    existing.detail = ev.detail || existing.detail;
    existing.timestamp = ev.created_at || existing.timestamp;

    if (action === "OPEN") {
      existing.status = "RUNNING";
    } else if (action === "CLOSE") {
      existing.status = "CLOSED";
    }

    byTicket.set(key, existing);
  }

  return Array.from(byTicket.values()).sort(
    (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
  );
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

    const matchedSub =
      subscribers && subscribers.length > 0 ? subscribers[0] : null;

    let eventsQuery = supabase
      .from("trade_events")
      .select(
        "id, subscriber_id, account_role, master_ticket, symbol, mapped_symbol, side, volume, open_price, close_price, profit, action, detail, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(200);

    // If querying a specific subscriber account, strictly return ONLY that subscriber's own events
    if (accountId || accountNumber) {
      if (!matchedSub?.id) {
        return res.status(200).json({
          master: master || null,
          subscribers: subscribers || [],
          events: [],
          tradeHistory: [],
        });
      }
      eventsQuery = eventsQuery
        .eq("account_role", "subscriber")
        .eq("subscriber_id", matchedSub.id);
    }

    const { data: events, error: eventsError } = await eventsQuery;
    if (eventsError) {
      return res.status(500).json({ error: eventsError.message });
    }

    const subscriberEvents = (events || []).filter(
      (ev) => String(ev.account_role || "").toLowerCase() === "subscriber"
    );
    const tradeHistory = buildSubscriberTradeHistory(subscriberEvents);

    return res.status(200).json({
      master: master || null,
      subscribers: subscribers || [],
      events: events || [],
      tradeHistory,
    });
  } catch (err) {
    console.error("get-status error:", err);
    return res.status(500).json({ error: err?.message || "Failed to load status." });
  }
}
