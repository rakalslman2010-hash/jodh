// إرسال تنبيهات Web Push مجاناً من Vercel. المتغيرات: VAPID_PUBLIC و VAPID_PRIVATE و VAPID_SUBJECT (بريدك الحقيقي بصيغة mailto:you@gmail.com)
const webpush = require("web-push");
const DB = (process.env.FIREBASE_URL || "https://a123-1b8a2-default-rtdb.europe-west1.firebasedatabase.app").replace(/\/+$/, "");
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false, why: "method" });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const room = String(b.room || ""), to = Array.isArray(b.to) ? b.to.slice(0, 50).map(String) : [];
    if (!room || !to.length) return res.status(400).json({ ok: false, why: "bad-request" });
    if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return res.status(500).json({ ok: false, why: "no-vapid-env" });
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@jawdat-halaqat.app", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    const r = await fetch(DB + "/jh-admin/push/" + encodeURIComponent(room) + ".json");
    if (!r.ok) return res.status(502).json({ ok: false, why: "firebase-read-" + r.status });
    const all = (await r.json()) || {};
    const payload = JSON.stringify({ title: String(b.title || "جودة الحلقات").slice(0, 80), body: String(b.body || "").slice(0, 200), url: String(b.url || "./index.html#tasks") });
    const jobs = [], fails = [];
    to.forEach((uid) => {
      const subs = all[uid] || {};
      Object.keys(subs).forEach((k) => {
        jobs.push(webpush.sendNotification(subs[k], payload, { TTL: 86400, urgency: "high" }).catch((e) => {
          fails.push({ code: e && e.statusCode, host: String(subs[k].endpoint || "").split("/")[2], msg: String((e && e.body) || (e && e.message) || "").slice(0, 160) });
          if (e && (e.statusCode === 404 || e.statusCode === 410)) return fetch(DB + "/jh-admin/push/" + encodeURIComponent(room) + "/" + encodeURIComponent(uid) + "/" + k + ".json", { method: "DELETE" });
        }));
      });
    });
    await Promise.all(jobs);
    res.status(200).json({ ok: true, n: jobs.length, failed: fails.length, fails: fails.slice(0, 3) });
  } catch (e) { res.status(500).json({ ok: false, why: "exception", msg: String((e && e.message) || e).slice(0, 160) }); }
};
