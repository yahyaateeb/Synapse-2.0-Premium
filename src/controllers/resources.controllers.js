import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import User from "../models/user.model.js";
import catchAsync from "../utils/cathAsync.js";
import { escapeRegex, getActiveDepartments } from "../utils/portalHelpers.js";

const APPROVED_FILTER = {
  $or: [{ status: "approved" }, { status: { $exists: false } }],
};

function buildResourceQuery(params = {}, extraFields = []) {
  const { q, subject, department, semester, year, academicYear, examType } = params;
  const conditions = [APPROVED_FILTER];

  if (q && String(q).trim()) {
    const rx = new RegExp(escapeRegex(String(q).trim()), "i");
    const orFields = [
      { title: rx },
      { subject: rx },
      { subcode: rx },
      { description: rx },
      { department: rx },
    ];
    for (const f of extraFields) orFields.push({ [f]: rx });
    conditions.push({ $or: orFields });
  }

  if (subject && String(subject).trim()) {
    conditions.push({ subject: new RegExp(escapeRegex(String(subject).trim()), "i") });
  }
  if (department && String(department).trim() && department !== "all") {
    conditions.push({ department: String(department).trim() });
  }
  if (semester && String(semester).trim() && semester !== "all") {
    conditions.push({ semester: String(semester).trim() });
  }
  if (year && String(year).trim() && year !== "all") {
    conditions.push({ year: String(year).trim() });
  }
  if (academicYear && String(academicYear).trim() && academicYear !== "all") {
    conditions.push({ academicYear: String(academicYear).trim() });
  }
  if (examType && String(examType).trim() && examType !== "all") {
    conditions.push({ examType: String(examType).trim() });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

const getModel = (type) => (type === "pyq" ? Pyq : type === "note" ? Note : null);

export const renderpyq = catchAsync(async (req, res) => {
  const filters = { ...req.query, ...req.body };
  const query = buildResourceQuery(filters, ["year"]);
  const [pyqs, departments] = await Promise.all([
    Pyq.find(query).sort({ createdAt: -1 }).lean(),
    getActiveDepartments(),
  ]);
  res.render("resources/pyq.ejs", {
    title: "Previous Year Question Papers",
    pyqs,
    departments,
    filters,
  });
});

export const rendernotes = catchAsync(async (req, res) => {
  const filters = { ...req.query, ...req.body };
  const query = buildResourceQuery(filters, ["module"]);
  const [notes, departments] = await Promise.all([
    Note.find(query).sort({ createdAt: -1 }).lean(),
    getActiveDepartments(),
  ]);
  res.render("resources/notes.ejs", {
    title: "Notes Library",
    notes,
    departments,
    filters,
  });
});

export const filter = catchAsync(async (req, res) => {
  const isPyq = req.path.includes("pyq");
  if (isPyq) return renderpyq(req, res);
  return rendernotes(req, res);
});

export const viewResource = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const Model = getModel(type);
  if (!Model) {
    req.flash("error", "Invalid resource type.");
    return res.redirect("/notes");
  }

  const resource = await Model.findById(id).lean();
  if (!resource) {
    req.flash("error", "Resource not found.");
    return res.redirect(type === "pyq" ? "/pyqs" : "/notes");
  }

  const isApproved = !resource.status || resource.status === "approved";
  const isOwner = req.user && resource.uploadedBy && String(resource.uploadedBy) === String(req.user._id);
  const isModerator = req.user && (req.user.role === "admin" || req.user.role === "faculty");

  if (!isApproved && !isOwner && !isModerator) {
    req.flash("error", "This resource is pending moderation and is not yet public.");
    return res.redirect(type === "pyq" ? "/pyqs" : "/notes");
  }

  const modelName = type === "pyq" ? "Pyq" : "Note";
  let isBookmarked = false;
  if (req.user && Array.isArray(req.user.bookmarks)) {
    isBookmarked = req.user.bookmarks.some(
      (b) => b.itemType === modelName && String(b.itemId) === String(resource._id)
    );
  }

  res.render("resources/detail.ejs", {
    title: resource.title || resource.subject || "Resource",
    resource,
    resourceType: type,
    isBookmarked,
  });
});

export const downloadResource = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const Model = getModel(type);
  if (!Model) return res.redirect("/notes");

  const resource = await Model.findByIdAndUpdate(
    id,
    { $inc: { downloads: 1 } },
    { new: true }
  ).lean();

  if (!resource || !resource.pdf?.url) {
    req.flash("error", "Download file is unavailable.");
    return res.redirect(type === "pyq" ? "/pyqs" : "/notes");
  }
  return res.redirect(resource.pdf.url);
});

export const toggleBookmark = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const modelName = type === "pyq" ? "Pyq" : type === "note" ? "Note" : null;
  if (!modelName) return res.redirect("/notes");

  const user = await User.findById(req.user._id);
  if (!user) {
    req.flash("error", "Bookmarks are available for unified Synapse accounts.");
    return res.redirect(`/resources/${type}/${id}`);
  }

  const idx = user.bookmarks.findIndex(
    (b) => b.itemType === modelName && String(b.itemId) === String(id)
  );
  if (idx >= 0) {
    user.bookmarks.splice(idx, 1);
    req.flash("success", "Removed from your saved bookmarks.");
  } else {
    user.bookmarks.push({ itemType: modelName, itemId: id });
    req.flash("success", "Saved to your bookmarks!");
  }
  await user.save();
  res.redirect(`/resources/${type}/${id}`);
});

export const rateResource = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const Model = getModel(type);
  if (!Model) return res.redirect("/notes");

  const value = Math.min(5, Math.max(1, Number(req.body.value) || 5));
  const review = String(req.body.review || "").trim();

  const resource = await Model.findById(id);
  if (!resource) {
    req.flash("error", "Resource not found.");
    return res.redirect("/notes");
  }

  const existingIdx = resource.ratings.findIndex(
    (r) => String(r.user) === String(req.user._id)
  );
  if (existingIdx >= 0) {
    resource.ratings[existingIdx].value = value;
    resource.ratings[existingIdx].review = review;
    resource.ratings[existingIdx].userName = req.user.name;
  } else {
    resource.ratings.push({
      user: req.user._id,
      userName: req.user.name,
      value,
      review,
    });
  }

  const total = resource.ratings.reduce((sum, r) => sum + r.value, 0);
  resource.averageRating = Number((total / resource.ratings.length).toFixed(1));
  await resource.save();

  req.flash("success", "Thank you for rating this resource!");
  res.redirect(`/resources/${type}/${id}`);
});

export const commentResource = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const Model = getModel(type);
  if (!Model) return res.redirect("/notes");

  const text = String(req.body.text || "").trim();
  if (!text) {
    req.flash("error", "Comment cannot be empty.");
    return res.redirect(`/resources/${type}/${id}`);
  }

  await Model.findByIdAndUpdate(id, {
    $push: {
      comments: {
        user: req.user._id,
        userName: req.user.name,
        userRole: req.user.role || "student",
        text,
      },
    },
  });

  req.flash("success", "Comment posted.");
  res.redirect(`/resources/${type}/${id}`);
});

export const reportResource = catchAsync(async (req, res) => {
  const { type, id } = req.params;
  const Model = getModel(type);
  if (!Model) return res.redirect("/notes");

  const reason = String(req.body.reason || "").trim();
  if (!reason) {
    req.flash("error", "Please provide a reason for reporting.");
    return res.redirect(`/resources/${type}/${id}`);
  }

  await Model.findByIdAndUpdate(id, {
    $push: {
      reports: {
        user: req.user._id,
        userName: req.user.name,
        reason,
        status: "open",
      },
    },
  });

  req.flash("success", "Report submitted to moderators for review.");
  res.redirect(`/resources/${type}/${id}`);
});

const resourcecontroller = {
  renderpyq,
  rendernotes,
  filter,
  viewResource,
  downloadResource,
  toggleBookmark,
  rateResource,
  commentResource,
  reportResource,
};

export default resourcecontroller;