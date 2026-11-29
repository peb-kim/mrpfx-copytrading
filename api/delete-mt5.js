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
    const { accountId, metaAccountId, accountNumber } = req.body || {};
    const targetId = accountId || metaAccountId;
    const supabase = getSupabaseAdmin();

    if (targetId) {
      await supabase.from("subscriber_accounts").delete().eq("id", targetId);
    } else if (accountNumber) {
      await supabase
        .from("subscriber_accounts")
        .delete()
        .eq("login", String(accountNumber).trim());
    }

    return res.status(200).json({
      success: true,
      message: "Account disconnected cleanly.",
    });
  } catch (err) {
    console.error("delete-mt5 error:", err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || "Unable to disconnect account." });
  }
}