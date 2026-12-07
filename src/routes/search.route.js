import express from "express";
import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import Announcement from "../models/announcement.model.js";
import catchAsync from "../utils/cathAsync.js";
import { escapeRegex } from "../utils/portalHelpers.js";

const router = express.Router();
const APPROVED = { $or: [{ status: "approved" }, { status: { $exists: false } }] };

router.get(
  "/",
  catchAsync(async (req, res) => {
    const q = String(req.query.q || "").trim().slice(0, 80);
    let notes = [];
    let pyqs = [];
    let announcements = [];
    let trending = false;

    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      const fields = (extra = []) => ({
        $and: [APPROVED, { $or: [{ title: rx }, { subject: rx }, { subcode: rx }, { description: rx }, ...extra] }],
      });
      [notes, pyqs, announcements] = await Promise.all([
        Note.find(fields()).sort({ createdAt: -1 }).limit(12).maxTimeMS(4000).lean(),
        Pyq.find(fields([{ year: rx }])).sort({ createdAt: -1 }).limit(12).maxTimeMS(4000).lean(),
        Announcement.find({
          isActive: true,
          targetAudience: "all",
          $or: [{ title: rx }, { body: rx }],
        })
          .sort({ pinned: -1, createdAt: -1 })
          .limit(5)
          .maxTimeMS(4000)
          .lean(),
      ]);
    } else {
      trending = true;
      [notes, pyqs] = await Promise.all([
        Note.find(APPROVED).sort({ downloads: -1, createdAt: -1 }).limit(6).maxTimeMS(4000).lean(),
        Pyq.find(APPROVED).sort({ downloads: -1, createdAt: -1 }).limit(6).maxTimeMS(4000).lean(),
      ]);
    }

    res.render("search/index.ejs", { title: q ? `Search: ${q}` : "Search", q, notes, pyqs, announcements, trending });
  })
);

export default router;
