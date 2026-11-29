import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";

export default async function handler(req, res) {
  if (req.method !== "DELETE" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const id = req.query?.id || req.body?.id;
    const role = req.query?.role || req.body?.role || "subscriber";

    if (!id) {
      return res.status(400).json({ error: "Account id is required" });
    }

    const supabase = getSupabaseAdmin();
    const table = role === "master" ? "master_account" : "subscriber_accounts";

    const { error } = await supabase.from(table).delete().eq("id", id);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.status(200).json({ deleted: true, id, role });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}