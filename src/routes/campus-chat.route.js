import express from "express";
import crypto from "crypto";
import CampusChatMessage from "../models/campusChatMessage.model.js";
import middleware from "../middleware.js";
const router = express.Router();
router.use(middleware.isLoggedIn);
const clean = (value) => String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
function aliasFor(req) {
  if (!req.session.campusChatAlias) {
    const names = ["Quiet Comet", "Curious Owl", "Campus Fox", "Midnight Coder", "Bright Pixel", "Nova Learner", "Study Buddy", "Blue Orbit"];
    req.session.campusChatAlias = `${names[crypto.randomInt(names.length)]} #${crypto.randomInt(100, 999)}`;
  }
  return req.session.campusChatAlias;
}
router.get("/", (req, res) => res.render("campus-chat/index.ejs", { title: "Campus Chat", chatAlias: aliasFor(req) }));
router.get("/messages", async (req, res, next) => {
  try {
    const since = req.query.since ? new Date(req.query.since) : null;
    const query = { isHidden: false };
    if (since && !Number.isNaN(since.getTime())) query.createdAt = { $gt: since };
    const messages = await CampusChatMessage.find(query).sort({ createdAt: -1 }).limit(60).lean().maxTimeMS(2500);
    res.set("Cache-Control", "no-store").json({ messages: messages.reverse().map(({ _id, alias, message, createdAt }) => ({ id: _id, alias, message, createdAt })) });
  } catch (err) { next(err); }
});
router.post("/messages", middleware.verifyCsrf, async (req, res, next) => {
  try {
    const message = clean(req.body.message);
    if (!message || message.length > 500) return res.status(400).json({ error: "Write a message between 1 and 500 characters." });
    const recent = await CampusChatMessage.findOne({ authorId: req.user._id, createdAt: { $gt: new Date(Date.now() - 2500) } }).select("_id").lean().maxTimeMS(2000);
    if (recent) return res.status(429).json({ error: "Please wait a moment before sending another message." });
    const saved = await CampusChatMessage.create({ alias: aliasFor(req), message, authorId: req.user._id });
    res.status(201).json({ message: { id: saved._id, alias: saved.alias, message: saved.message, createdAt: saved.createdAt } });
  } catch (err) { next(err); }
});
router.post("/messages/:id/report", middleware.verifyCsrf, async (req, res, next) => {
  try {
    const item = await CampusChatMessage.findById(req.params.id);
    if (!item || item.isHidden) return res.status(404).json({ error: "Message not found." });
    if (String(item.authorId) === String(req.user._id)) return res.status(400).json({ error: "You cannot report your own message." });
    if (item.reportedBy.some(id => String(id) === String(req.user._id))) return res.status(409).json({ error: "You have already reported this message." });
    item.reportedBy.push(req.user._id);
    item.reportCount = item.reportedBy.length;
    if (item.reportCount >= 3) item.isHidden = true;
    await item.save();
    res.json({ ok: true, message: "Thanks. Your report has been recorded." });
  } catch (err) { next(err); }
});
export default router;
