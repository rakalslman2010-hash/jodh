// إرسال تنبيهات Web Push مجاناً من Vercel. المتغيرات: VAPID_PUBLIC و VAPID_PRIVATE (و VAPID_SUBJECT اختياري)
const webpush = require("web-push");
const DB = (process.env.FIREBASE_URL || "https://a123-1b8a2-default-rtdb.europe-west1.firebasedatabase.app").replace(/\/+$/, "");
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const room = String(b.room || ""), to = Array.isArray(b.to) ? b.to.slice(0, 50).map(String) : [];
    if (!room || !to.length || !process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return res.status(400).json({ ok: false });
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    const r = await fetch(DB + "/jh-admin/push/" + encodeURIComponent(room) + ".json");
    const all = (await r.json()) || {};
    const payload = JSON.stringify({ title: String(b.title || "جودة الحلقات").slice(0, 80), body: String(b.body || "").slice(0, 200), url: String(b.url || "./index.html#tasks") });
    const jobs = [];
    to.forEach((uid) => {
      const subs = all[uid] || {};
      Object.keys(subs).forEach((k) => {
        jobs.push(webpush.sendNotification(subs[k], payload).catch((e) => {
          if (e && (e.statusCode === 404 || e.statusCode === 410)) return fetch(DB + "/jh-admin/push/" + encodeURIComponent(room) + "/" + encodeURIComponent(uid) + "/" + k + ".json", { method: "DELETE" });
        }));
      });
    });
    await Promise.all(jobs);
    res.status(200).json({ ok: true, n: jobs.length });
  } catch (e) { res.status(500).json({ ok: false }); }
};
