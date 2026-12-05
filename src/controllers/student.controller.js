import Student from "../models/student.model.js";
import User from "../models/user.model.js";
import Result from "../models/result.model.js";
import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import Subject from "../models/subject.model.js";
import Announcement from "../models/announcement.model.js";
import Notification from "../models/notification.model.js";
import catchAsync from "../utils/cathAsync.js";
import { getActiveDepartments, getSiteConfig, logActivity } from "../utils/portalHelpers.js";

const buildAnnouncementQuery = (user) => {
  const now = new Date();
  const base = {
    isActive: true,
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
  };
  if (!user) {
    return { ...base, targetAudience: "all" };
  }
  const audienceOr = [{ targetAudience: "all" }];
  if (user.role === "student") audienceOr.push({ targetAudience: "students" });
  if (user.role === "faculty") audienceOr.push({ targetAudience: "faculty" });
  if (user.department) {
    audienceOr.push({ targetAudience: "department", targetDepartment: user.department });
  }
  if (user.role === "admin") {
    return base;
  }
  return { $and: [base, { $or: audienceOr }] };
};


export const renderHome = catchAsync(async (req, res) => {
  const announcementsPromise = Announcement.find(
    buildAnnouncementQuery(req.user)
  )
    .sort({ pinned: -1, createdAt: -1 })
    .limit(4)
    .lean()
    .catch((error) => {
      console.error(
        "Homepage announcements unavailable:",
        error.message
      );
      return [];
    });

  const [siteConfig, announcements, notesCount, pyqsCount] =
    await Promise.all([
      getSiteConfig(),
      announcementsPromise,
      Note.countDocuments({
        $or: [
          { status: "approved" },
          { status: { $exists: false } },
        ],
      }),
      Pyq.countDocuments({
        $or: [
          { status: "approved" },
          { status: { $exists: false } },
        ],
      }),
    ]);

  res.render("home.ejs", {
    title: "Campus Hub",
    siteConfig,
    announcements,
    stats: { notesCount, pyqsCount },
  });
});


export const renderAcademic = catchAsync(async (req, res) => {
  const [departments, subjects] = await Promise.all([
    getActiveDepartments(),
    Subject.find({}).sort({ semester: 1, code: 1 }).lean(),
  ]);
  res.render("nav/academic.ejs", { title: "Academics", departments, subjects });
});

export const renderAbout = catchAsync(async (req, res) => {
  const siteConfig = await getSiteConfig();
  res.render("nav/about.ejs", { title: "About Synapse", siteConfig });
});

export const renderStudentDashboard = catchAsync(async (req, res) => {
  const userId = req.user._id;
  const [myNotes, myPyqs, announcements, unreadCount, recentNotes] = await Promise.all([
    Note.find({ uploadedBy: userId }).sort({ createdAt: -1 }).lean(),
    Pyq.find({ uploadedBy: userId }).sort({ createdAt: -1 }).lean(),
    Announcement.find(buildAnnouncementQuery(req.user))
      .sort({ pinned: -1, createdAt: -1 })
      .limit(5)
      .lean(),
    Notification.countDocuments({ recipient: userId, isRead: false }),
    Note.find({ $or: [{ status: "approved" }, { status: { $exists: false } }] })
      .sort({ createdAt: -1 })
      .limit(4)
      .lean(),
  ]);

  const allContribs = [...myNotes, ...myPyqs];
  const contribStats = {
    total: allContribs.length,
    pending: allContribs.filter((c) => c.status === "pending").length,
    approved: allContribs.filter((c) => !c.status || c.status === "approved").length,
    rejected: allContribs.filter((c) => c.status === "rejected").length,
  };

  res.render("student/dashboard.ejs", {
    title: "Student Dashboard",
    contribStats,
    recentContribs: allContribs.slice(0, 5),
    announcements,
    unreadCount,
    recentNotes,
    bookmarksCount: (req.user.bookmarks || []).length,
    registeredCount: (req.user.registeredSubjects || []).length,
  });
});

export const renderProfile = catchAsync(async (req, res) => {
  const departments = await getActiveDepartments();
  res.render("student/profile.ejs", {
    title: "My Profile",
    profileUser: req.user,
    departments,
  });
});

export const updateProfile = catchAsync(async (req, res) => {
  const { name, phone, department, currentSemester, bio } = req.body;
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    req.flash("error", "Name cannot be empty.");
    return res.redirect("/student/profile");
  }

  const user = await User.findById(req.user._id);
  if (user) {
    user.name = cleanName;
    user.phone = String(phone || "").trim();
    if (department) user.department = String(department).trim();
    if (currentSemester) user.currentSemester = Math.min(8, Math.max(1, Number(currentSemester) || 1));
    user.bio = String(bio || "").trim();
    await user.save();

    if (user.studentProfile) {
      await Student.findByIdAndUpdate(user.studentProfile, {
        name: user.name,
        phone: user.phone,
        department: user.department,
        currentSemester: user.currentSemester,
      }).catch(() => {});
    }
  } else if (req.user.usn) {
    await Student.findOneAndUpdate(
      { usn: req.user.usn },
      {
        name: cleanName,
        phone: String(phone || "").trim(),
        department: String(department || req.user.department).trim(),
        currentSemester: Math.min(8, Math.max(1, Number(currentSemester) || 1)),
      }
    );
  }

  await logActivity({
    user: req.user,
    action: "PROFILE_UPDATED",
    targetType: "User",
    targetId: req.user._id,
    details: "Updated personal profile",
  });

  req.flash("success", "Profile updated successfully!");
  res.redirect("/student/profile");
});

export const renderMyContributions = catchAsync(async (req, res) => {
  const [notes, pyqs] = await Promise.all([
    Note.find({ uploadedBy: req.user._id }).sort({ createdAt: -1 }).lean(),
    Pyq.find({ uploadedBy: req.user._id }).sort({ createdAt: -1 }).lean(),
  ]);

  res.render("student/contributions.ejs", {
    title: "My Contributions",
    notes,
    pyqs,
  });
});

export const renderBookmarks = catchAsync(async (req, res) => {
  const bookmarks = req.user.bookmarks || [];
  const noteIds = bookmarks.filter((b) => b.itemType === "Note").map((b) => b.itemId);
  const pyqIds = bookmarks.filter((b) => b.itemType === "Pyq").map((b) => b.itemId);

  const [savedNotes, savedPyqs] = await Promise.all([
    noteIds.length ? Note.find({ _id: { $in: noteIds } }).lean() : [],
    pyqIds.length ? Pyq.find({ _id: { $in: pyqIds } }).lean() : [],
  ]);

  res.render("student/bookmarks.ejs", {
    title: "Saved Bookmarks",
    savedNotes,
    savedPyqs,
  });
});

export const renderNotifications = catchAsync(async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.render("student/notifications.ejs", {
    title: "Notification Center",
    notifications,
  });
});

export const markNotificationRead = catchAsync(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { isRead: true },
    { new: true }
  );
  if (notif && notif.link && req.query.go === "1") {
    return res.redirect(notif.link);
  }
  res.redirect("/notifications");
});

export const markAllNotificationsRead = catchAsync(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true });
  req.flash("success", "All notifications marked as read.");
  res.redirect("/notifications");
});

export const renderAnnouncements = catchAsync(async (req, res) => {
  const announcements = await Announcement.find(buildAnnouncementQuery(req.user))
    .sort({ pinned: -1, createdAt: -1 })
    .lean();

  res.render("nav/announcements.ejs", {
    title: "Campus Announcements",
    announcements,
  });
});

export const FindStudent = catchAsync(async (req, res) => {
  const usn = String(req.params.usn || "").trim().toUpperCase();

  if (!req.user) {
    req.flash("error", "You must be logged in.");
    return res.redirect("/login");
  }

  const isSelf = req.user.usn && req.user.usn.toUpperCase() === usn;
  const isPrivileged = req.user.role === "admin" || req.user.role === "faculty";
  if (!isSelf && !isPrivileged) {
    req.flash("error", "Unauthorized access.");
    return res.redirect("/student/dashboard");
  }

  const student =
    (await Student.findOne({ usn }).lean()) ||
    (await User.findOne({ usn }).lean());

  if (!student) {
    req.flash("error", "Student profile not found.");
    return res.redirect("/student/dashboard");
  }

  const result = await Result.findOne({ student: student._id }).sort({ createdAt: -1 }).lean();
  res.render("student/StudentInfo.ejs", {
    title: `${student.name} — Student Profile`,
    student,
    result: result || null,
  });
});

const navController = {
  renderHome,
  renderAcademic,
  renderAbout,
  renderStudentDashboard,
  renderProfile,
  updateProfile,
  renderMyContributions,
  renderBookmarks,
  renderNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  renderAnnouncements,
  FindStudent,
};

export default navController;
