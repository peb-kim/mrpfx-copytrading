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
  const chronological = [...rawEvents].reverse();
  const byTicket = new Map();

  for (const ev of chronological) {
    const action = String(ev.action || "").toUpperCase();
    if (action === "ERROR") continue;
    if (ev.master_ticket == null) continue;

    const key = String(ev.master_ticket);
    const existing = byTicket.get(key);

    // Only include trades that were opened/mirrored (ignore orphan CLOSE/MODIFY rows)
    if (action !== "OPEN" && !existing) {
      continue;
    }

    const row = existing || {
      id: ev.id,
      ticket: ev.master_ticket,
      masterTicket: ev.master_ticket,
      symbol: ev.mapped_symbol || ev.symbol,
      type: String(ev.side || "BUY").toUpperCase(),
      lots: Number(ev.volume || 0),
      volume: Number(ev.volume || 0),
      openPrice: Number(ev.open_price || 0),
      closePrice: ev.close_price != null ? Number(ev.close_price) : null,
      profit: Number(ev.profit || 0),
      status: "RUNNING",
      detail: ev.detail || "",
      timestamp: ev.created_at,
    };

    row.id = ev.id;
    row.symbol = ev.mapped_symbol || ev.symbol || row.symbol;
    row.type = String(ev.side || row.type || "BUY").toUpperCase();
    row.lots = Number(ev.volume ?? row.lots ?? 0);
    row.volume = row.lots;

    if (ev.open_price != null && Number(ev.open_price) > 0) {
      row.openPrice = Number(ev.open_price);
    }
    if (ev.close_price != null && Number(ev.close_price) > 0) {
      row.closePrice = Number(ev.close_price);
    }
    if (ev.profit != null && action !== "MODIFY") {
      row.profit = Number(ev.profit);
    }

    row.detail = ev.detail || row.detail;
    row.timestamp = ev.created_at || row.timestamp;

    if (action === "OPEN") {
      row.status = "RUNNING";
    } else if (action === "CLOSE") {
      row.status = "CLOSED";
    }

    byTicket.set(key, row);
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
      .limit(500);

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
        .eq("subscriber_id", matchedSub.id)
        .not("master_ticket", "is", null);
    }

    const { data: events, error: eventsError } = await eventsQuery;
    if (eventsError) {
      return res.status(500).json({ error: eventsError.message });
    }

    const subscriberEvents = (events || []).filter(
      (ev) =>
        String(ev.account_role || "").toLowerCase() === "subscriber" &&
        ev.master_ticket != null
    );
    const tradeHistory = buildSubscriberTradeHistory(subscriberEvents);

    return res.status(200).json({
      master: master || null,
      subscribers: subscribers || [],
      events: subscriberEvents,
      tradeHistory,
    });
  } catch (err) {
    console.error("get-status error:", err);
    return res.status(500).json({ error: err?.message || "Failed to load status." });
  }
}
