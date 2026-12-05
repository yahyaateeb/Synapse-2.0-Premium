import express from "express";
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import Faculty from "../models/faculty.model.js";
import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import Announcement from "../models/announcement.model.js";
import User from "../models/user.model.js";
import middleware from "../middleware.js";
import catchAsync from "../utils/cathAsync.js";
import cloud from "../cloudinary/index.js";
import {
  escapeRegex,
  getActiveDepartments,
  logActivity,
  createNotification,
  broadcastNotification,
} from "../utils/portalHelpers.js";

const { cloudinary } = cloud;
const router = express.Router();

const avatarStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "faculty_photos",
    allowedFormats: ["jpg", "jpeg", "png", "webp"],
    public_id: (req, file) => `faculty-${req.user?._id || "photo"}-${Date.now()}`,
  },
});

const uploadPhoto = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ==========================================
// PUBLIC / DIRECTORY ROUTES
// ==========================================
router.get(
  "/faculty",
  catchAsync(async (req, res) => {
    const { q, department } = req.query;
    const query = { isActive: { $ne: false } };
    if (q && String(q).trim()) {
      const rx = new RegExp(escapeRegex(String(q).trim()), "i");
      query.$or = [
        { name: rx },
        { email: rx },
        { department: rx },
        { designation: rx },
        { specialization: rx },
        { subjects: rx },
      ];
    }
    if (department && department !== "all") {
      query.department = String(department).trim();
    }

    const [faculties, departments] = await Promise.all([
      Faculty.find(query).sort({ name: 1 }).lean(),
      getActiveDepartments(),
    ]);
    res.render("faculty/Faculties.ejs", {
      title: "Faculty Directory",
      faculties,
      departments,
      filters: { q: q || "", department: department || "all" },
    });
  })
);

router.get(
  "/faculty/:id",
  catchAsync(async (req, res) => {
    const { id } = req.params;
    const faculty =
      (await Faculty.findOne({ facultyId: id.toUpperCase() }).lean()) ||
      (id.match(/^[0-9a-fA-F]{24}$/) ? await Faculty.findById(id).lean() : null);

    if (!faculty) {
      req.flash("error", "Faculty member not found.");
      return res.redirect("/faculty");
    }
    res.render("faculty/FacultyInfo.ejs", {
      title: `${faculty.name} — Faculty Profile`,
      faculty,
    });
  })
);

// ==========================================
// FACULTY PORTAL ROUTES (faculty or admin)
// ==========================================
router.get(
  "/faculty-portal/dashboard",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const [myNotesCount, myPyqsCount, pendingNotesCount, pendingPyqsCount, recentAnnouncements, facultyProfile] =
      await Promise.all([
        Note.countDocuments({ uploadedBy: req.user._id }),
        Pyq.countDocuments({ uploadedBy: req.user._id }),
        Note.countDocuments({ status: "pending" }),
        Pyq.countDocuments({ status: "pending" }),
        Announcement.find({ isActive: true }).sort({ pinned: -1, createdAt: -1 }).limit(5).lean(),
        Faculty.findOne({ $or: [{ user: req.user._id }, { email: req.user.email }] }).lean(),
      ]);

    res.render("faculty/dashboard.ejs", {
      title: "Faculty Portal",
      stats: {
        myUploads: myNotesCount + myPyqsCount,
        pendingReviews: pendingNotesCount + pendingPyqsCount,
      },
      recentAnnouncements,
      facultyProfile,
    });
  })
);

router
  .route("/faculty-portal/profile")
  .get(
    middleware.isFacultyOrAdmin,
    catchAsync(async (req, res) => {
      const [faculty, departments] = await Promise.all([
        Faculty.findOne({ $or: [{ user: req.user._id }, { email: req.user.email }] }).lean(),
        getActiveDepartments(),
      ]);
      res.render("faculty/profile.ejs", {
        title: "Faculty Profile",
        faculty,
        departments,
      });
    })
  )
  .post(
    middleware.isFacultyOrAdmin,
    (req, res, next) => {
      uploadPhoto.single("photo")(req, res, (err) => {
        if (err) {
          req.flash("error", "Photo upload failed (max 5MB JPG/PNG/WebP).");
          return res.redirect("/faculty-portal/profile");
        }
        next();
      });
    },
    catchAsync(async (req, res) => {
      const { name, designation, department, phone, specialization, bio, subjects, achievements } = req.body;
      const subjectList = String(subjects || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const achievementList = String(achievements || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const user = await User.findById(req.user._id);
      if (user) {
        if (name) user.name = name.trim();
        if (department) user.department = department.trim();
        if (phone !== undefined) user.phone = phone.trim();
        if (bio !== undefined) user.bio = bio.trim();
        if (req.file?.path) user.avatarUrl = req.file.path;
        await user.save();
      }

      let faculty = await Faculty.findOne({ $or: [{ user: req.user._id }, { email: req.user.email }] });
      if (!faculty) {
        faculty = new Faculty({
          user: req.user._id,
          name: name?.trim() || req.user.name,
          email: req.user.email,
          department: department?.trim() || req.user.department,
          facultyId: req.user.facultyId || `FAC-${Date.now().toString().slice(-5)}`,
        });
      } else {
        if (name) faculty.name = name.trim();
        if (department) faculty.department = department.trim();
      }
      faculty.designation = String(designation || "Assistant Professor").trim();
      faculty.phone = String(phone || "").trim();
      faculty.specialization = String(specialization || "").trim();
      faculty.bio = String(bio || "").trim();
      faculty.subjects = subjectList;
      faculty.achievements = achievementList;
      if (req.file?.path) faculty.photoUrl = req.file.path;
      await faculty.save();

      await logActivity({
        user: req.user,
        action: "FACULTY_PROFILE_UPDATED",
        targetType: "Faculty",
        targetId: faculty._id,
        details: `Updated faculty profile (${faculty.email})`,
      });

      req.flash("success", "Faculty profile updated successfully!");
      res.redirect("/faculty-portal/profile");
    })
  );

router.get(
  "/faculty-portal/resources",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const [notes, pyqs] = await Promise.all([
      Note.find({ uploadedBy: req.user._id }).sort({ createdAt: -1 }).lean(),
      Pyq.find({ uploadedBy: req.user._id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.render("faculty/resources.ejs", {
      title: "My Uploaded Resources",
      notes,
      pyqs,
    });
  })
);

router.post(
  "/faculty-portal/resources/:type/:id/delete",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const Model = req.params.type === "pyq" ? Pyq : Note;
    const item = await Model.findOne({ _id: req.params.id, uploadedBy: req.user._id });
    if (!item) {
      req.flash("error", "Resource not found or you do not have permission to delete it.");
      return res.redirect("/faculty-portal/resources");
    }
    await item.deleteOne();
    await logActivity({
      user: req.user,
      action: "FACULTY_RESOURCE_DELETED",
      targetType: req.params.type,
      targetId: req.params.id,
      details: `Deleted ${item.title || item.subject}`,
    });
    req.flash("success", "Resource removed.");
    res.redirect("/faculty-portal/resources");
  })
);

router.get(
  "/faculty-portal/contributions",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const [pendingNotes, pendingPyqs] = await Promise.all([
      Note.find({ status: "pending" }).sort({ createdAt: -1 }).lean(),
      Pyq.find({ status: "pending" }).sort({ createdAt: -1 }).lean(),
    ]);
    res.render("faculty/contributions.ejs", {
      title: "Review Student Contributions",
      pendingNotes,
      pendingPyqs,
    });
  })
);

router.post(
  "/faculty-portal/contributions/:type/:id/approve",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const Model = req.params.type === "pyq" ? Pyq : Note;
    const item = await Model.findByIdAndUpdate(
      req.params.id,
      {
        status: "approved",
        rejectionReason: "",
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
      { new: true }
    );
    if (item) {
      await createNotification({
        recipientId: item.uploadedBy,
        title: "Contribution Approved!",
        message: `Your ${req.params.type === "pyq" ? "question paper" : "notes"} "${item.title || item.subject}" has been approved and published.`,
        type: "contribution_approved",
        link: `/resources/${req.params.type}/${item._id}`,
      });
      await logActivity({
        user: req.user,
        action: "CONTRIBUTION_APPROVED",
        targetType: req.params.type,
        targetId: item._id,
        details: `Approved ${item.title || item.subject}`,
      });
    }
    req.flash("success", "Contribution approved and published!");
    res.redirect("/faculty-portal/contributions");
  })
);

router.post(
  "/faculty-portal/contributions/:type/:id/reject",
  middleware.isFacultyOrAdmin,
  catchAsync(async (req, res) => {
    const Model = req.params.type === "pyq" ? Pyq : Note;
    const reason = String(req.body.reason || "Does not meet academic formatting or quality guidelines.").trim();
    const item = await Model.findByIdAndUpdate(
      req.params.id,
      {
        status: "rejected",
        rejectionReason: reason,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
      { new: true }
    );
    if (item) {
      await createNotification({
        recipientId: item.uploadedBy,
        title: "Contribution Needs Revision",
        message: `Your submission "${item.title || item.subject}" was not approved. Reason: ${reason}`,
        type: "contribution_rejected",
        link: "/student/contributions",
      });
      await logActivity({
        user: req.user,
        action: "CONTRIBUTION_REJECTED",
        targetType: req.params.type,
        targetId: item._id,
        details: `Rejected ${item.title || item.subject}: ${reason}`,
      });
    }
    req.flash("success", "Contribution rejected and student notified.");
    res.redirect("/faculty-portal/contributions");
  })
);

router
  .route("/faculty-portal/announcements")
  .get(
    middleware.isFacultyOrAdmin,
    catchAsync(async (req, res) => {
      const [announcements, departments] = await Promise.all([
        Announcement.find({ publishedBy: req.user._id }).sort({ createdAt: -1 }).lean(),
        getActiveDepartments(),
      ]);
      res.render("faculty/announcements.ejs", {
        title: "Publish Academic Announcements",
        announcements,
        departments,
      });
    })
  )
  .post(
    middleware.isFacultyOrAdmin,
    catchAsync(async (req, res) => {
      const { title, body, category, targetAudience, targetDepartment } = req.body;
      const audience = ["students", "department", "all"].includes(targetAudience) ? targetAudience : "students";

      const ann = await Announcement.create({
        title: String(title || "").trim(),
        body: String(body || "").trim(),
        category: category || "academic",
        targetAudience: audience,
        targetDepartment: audience === "department" ? String(targetDepartment || req.user.department).trim() : "",
        publishedBy: req.user._id,
        publisherName: req.user.name,
        publisherRole: req.user.role === "admin" ? "admin" : "faculty",
      });

      await broadcastNotification({
        targetAudience: ann.targetAudience,
        targetDepartment: ann.targetDepartment,
        title: `Announcement: ${ann.title}`,
        message: ann.body.slice(0, 140),
        type: "announcement",
        link: "/announcements",
        excludeUserId: req.user._id,
      });

      await logActivity({
        user: req.user,
        action: "ANNOUNCEMENT_PUBLISHED",
        targetType: "Announcement",
        targetId: ann._id,
        details: ann.title,
      });

      req.flash("success", "Academic announcement published!");
      res.redirect("/faculty-portal/announcements");
    })
  );

export default router;