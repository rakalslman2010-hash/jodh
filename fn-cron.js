// يولّد المهام الأسبوعية المتكررة تلقائياً، ويرسل تنبيهات «حان وقت المهمة» و«متأخرة» وهو التطبيق مغلق. يُستدعى من خدمة جدولة مجانية (cron-job.org) كل ساعة تقريباً.
// المتغيرات: VAPID_PUBLIC و VAPID_PRIVATE و CRON_SECRET (واختيارياً TZ مثل Asia/Riyadh)
const webpush = require("web-push");
const DB = (process.env.FIREBASE_URL || "https://a123-1b8a2-default-rtdb.europe-west1.firebasedatabase.app").replace(/\/+$/, "");
const TZ = process.env.TZ_NAME || "Asia/Riyadh";
const j = (p, o) => fetch(DB + p, o).then((r) => r.json());
module.exports = async (req, res) => {
  const auth = req.headers.authorization === "Bearer " + process.env.CRON_SECRET || (req.query && req.query.key === process.env.CRON_SECRET);
  if (!process.env.CRON_SECRET || !auth) return res.status(401).json({ ok: false });
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@jawdat-halaqat.app", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    const now = new Date(), today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
    const hour = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(now);
    const quiet = false; // التنبيهات تُرسل في كل الأوقات
    const rooms = (await j("/jh-rooms.json?shallow=true")) || {};
    const ymd = (d) => d.toISOString().slice(0, 10);
    const base = new Date(today + "T00:00:00Z"), ws = new Date(base.getTime() - base.getUTCDay() * 864e5);
    let sent = 0, made = 0;
    for (const room of Object.keys(rooms)) {
      const [m, subs, stt] = await Promise.all([j("/jh-rooms/" + encodeURIComponent(room) + "/m.json"), j("/jh-admin/push/" + encodeURIComponent(room) + ".json"), j("/jh-admin/pushstate/" + encodeURIComponent(room) + ".json")]);
      if (!m) continue;
      /* توليد المهام المتكررة أسبوعياً لهذا الأسبوع (الأحد = 0) دون الحاجة لفتح التطبيق */
      const gen = {};
      Object.keys(m).forEach((key) => {
        const p = m[key] && m[key].v;
        if (key.indexOf("tasks~") !== 0 || !p || p.type !== "tpl") return;
        for (let i = 0; i < 4; i++) {
          const hl = ((p.dm || {})["d" + i] || []).map((x) => m["halaqat~" + x] && m["halaqat~" + x].v).filter(Boolean);
          if (!hl.length) continue;
          const ds = ymd(new Date(ws.getTime() + i * 864e5));
          if (ds < p.from) continue;
          (p.tt === "visit" ? hl.map((h) => [h]) : [hl]).forEach((g) => {
            const id = "r_" + p.id + "_" + ds + (p.tt === "visit" ? "_" + g[0].id : "");
            if (m["tasks~" + id] || (p.skip && p.skip[id])) return;
            const t = { id, type: p.tt, title: p.title || ("زيارة " + g[0].name), desc: p.desc || "", hid: g[0].id, hids: g.map((h) => h.id), hn: g.map((h) => h.name).join("، "), kind: p.kind || "", to: p.to || [], by: p.by, byn: p.byn, start: ds, due: ds, ts: Date.now(), done: {}, tpl: p.id };
            gen["tasks~" + id] = { v: t, ts: Date.now() };
          });
        }
      });
      if (Object.keys(gen).length) { await j("/jh-rooms/" + encodeURIComponent(room) + "/m.json", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(gen) }); Object.assign(m, gen); made += Object.keys(gen).length; }
      if (!subs || quiet) continue;
      const state = stt || {}, up = {}, jobs = [];
      const push = (uid, title, body) => Object.keys(subs[uid] || {}).forEach((k) => {
        sent++;
        jobs.push(webpush.sendNotification(subs[uid][k], JSON.stringify({ title, body, url: "./index.html#tasks" }), { TTL: 86400, urgency: "high" }).catch((e) => {
          if (e && (e.statusCode === 404 || e.statusCode === 410)) return fetch(DB + "/jh-admin/push/" + encodeURIComponent(room) + "/" + encodeURIComponent(uid) + "/" + k + ".json", { method: "DELETE" });
        }));
      });
      Object.keys(m).forEach((key) => {
        if (key.indexOf("tasks~") !== 0 || !m[key] || !m[key].v) return;
        const t = m[key].v;
        if (t.type === "tpl" || !Array.isArray(t.to)) return;
        t.to.forEach((uid) => {
          if ((t.done || {})[uid]) return;
          const sk = (t.id + "_" + uid).replace(/[.$#\[\]\/]/g, "");
          const st = state[sk] || {};
          if (t.start && t.start <= today && !st.s) { up[sk] = Object.assign({}, st, { s: 1 }); push(uid, "حان وقت مهمة", t.title); }
          else if (t.due && t.due < today && st.l !== today) { up[sk] = Object.assign({}, st, { l: today }); push(uid, "مهمة متأخرة", t.title); }
        });
      });
      await Promise.all(jobs);
      if (Object.keys(up).length) await j("/jh-admin/pushstate/" + encodeURIComponent(room) + ".json", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(up) });
    }
    res.status(200).json({ ok: true, sent, made });
  } catch (e) { res.status(500).json({ ok: false }); }
};
