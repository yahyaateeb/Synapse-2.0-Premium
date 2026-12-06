import User from "../models/user.model.js";
import Student from "../models/student.model.js";
import Faculty from "../models/faculty.model.js";
import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import Department from "../models/department.model.js";
import Subject from "../models/subject.model.js";
import Announcement from "../models/announcement.model.js";
import SiteConfig from "../models/siteConfig.model.js";
import ActivityLog from "../models/activityLog.model.js";
import catchAsync from "../utils/cathAsync.js";
import {
  escapeRegex,
  getActiveDepartments,
  getSiteConfig,
  generateQrDataUrl,
  logActivity,
  createNotification,
  broadcastNotification,
} from "../utils/portalHelpers.js";

export const renderDashboard = catchAsync(async (req, res) => {
  const [
    totalStudents,
    totalFaculty,
    totalAdmins,
    totalNotes,
    totalPyqs,
    pendingNotes,
    pendingPyqs,
    approvedNotes,
    approvedPyqs,
    rejectedNotes,
    rejectedPyqs,
    recentUsers,
    recentLogs,
  ] = await Promise.all([
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "faculty" }),
    User.countDocuments({ role: "admin" }),
    Note.countDocuments({}),
    Pyq.countDocuments({}),
    Note.countDocuments({ status: "pending" }),
    Pyq.countDocuments({ status: "pending" }),
    Note.countDocuments({ $or: [{ status: "approved" }, { status: { $exists: false } }] }),
    Pyq.countDocuments({ $or: [{ status: "approved" }, { status: { $exists: false } }] }),
    Note.countDocuments({ status: "rejected" }),
    Pyq.countDocuments({ status: "rejected" }),
    User.find({}).sort({ createdAt: -1 }).limit(6).lean(),
    ActivityLog.find({}).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  res.render("admin/dashboard.ejs", {
    title: "Admin Dashboard",
    stats: {
      totalStudents,
      totalFaculty,
      totalAdmins,
      totalResources: totalNotes + totalPyqs,
      pendingContributions: pendingNotes + pendingPyqs,
      approvedContributions: approvedNotes + approvedPyqs,
      rejectedContributions: rejectedNotes + rejectedPyqs,
    },
    recentUsers,
    recentLogs,
  });
});

export const renderUsers = catchAsync(async (req, res) => {
  const { q, role, department } = req.query;
  const query = {};
  if (role && role !== "all") query.role = role;
  if (department && department !== "all") query.department = department;
  if (q && String(q).trim()) {
    const rx = new RegExp(escapeRegex(String(q).trim()), "i");
    query.$or = [{ name: rx }, { email: rx }, { usn: rx }, { facultyId: rx }];
  }

  const [users, departments] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).lean(),
    getActiveDepartments(),
  ]);

  res.render("admin/users.ejs", {
    title: "User Management",
    users,
    departments,
    filters: { q: q || "", role: role || "all", department: department || "all" },
  });
});

export const createUser = catchAsync(async (req, res) => {
  const { name, email, password, role, department, usn, facultyId, currentSemester, phone } = req.body;
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanRole = ["student", "faculty", "admin"].includes(role) ? role : "student";

  if (!name || !cleanEmail || !password || password.length < 6) {
    req.flash("error", "Name, valid email, and password (min 6 chars) are required.");
    return res.redirect("/admin/users");
  }

  const existing = await User.findOne({ email: cleanEmail });
  if (existing) {
    req.flash("error", "An account with this email already exists.");
    return res.redirect("/admin/users");
  }

  const cleanUsn = cleanRole === "student" && usn ? String(usn).trim().toUpperCase() : undefined;
  const cleanFacId =
    cleanRole === "faculty"
      ? String(facultyId || `FAC-${Date.now().toString().slice(-5)}`).trim().toUpperCase()
      : undefined;

  const qrData = await generateQrDataUrl(`SYNAPSE:${cleanRole.toUpperCase()}:${cleanUsn || cleanFacId || cleanEmail}`);

  const newUser = new User({
    name: String(name).trim(),
    email: cleanEmail,
    usn: cleanUsn,
    facultyId: cleanFacId,
    role: cleanRole,
    department: String(department || "Computer Science and Engineering").trim(),
    currentSemester: cleanRole === "student" ? Math.min(8, Math.max(1, Number(currentSemester) || 1)) : 1,
    phone: String(phone || "").trim(),
    qrCodeString: qrData,
    isActive: true,
    isEmailVerified: true,
  });
  await newUser.setPassword(password);

  if (cleanRole === "student" && cleanUsn) {
    const st = await Student.create({
      name: newUser.name,
      usn: cleanUsn,
      email: cleanEmail,
      phone: newUser.phone,
      department: newUser.department,
      currentSemester: newUser.currentSemester,
      qrCodeString: qrData,
    });
    newUser.studentProfile = st._id;
  } else if (cleanRole === "faculty") {
    const fac = await Faculty.create({
      user: newUser._id,
      name: newUser.name,
      email: cleanEmail,
      department: newUser.department,
      facultyId: cleanFacId,
      phone: newUser.phone,
      faculty_qr: qrData,
      isActive: true,
    });
    newUser.facultyProfile = fac._id;
  }

  await newUser.save();
  await logActivity({
    user: req.user,
    action: "ADMIN_CREATED_USER",
    targetType: "User",
    targetId: newUser._id,
    details: `Created ${cleanRole} (${cleanEmail})`,
  });

  req.flash("success", `${cleanRole.toUpperCase()} account created for ${newUser.name}.`);
  res.redirect("/admin/users");
});

export const toggleUserActive = catchAsync(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    req.flash("error", "You cannot deactivate your own administrator account.");
    return res.redirect("/admin/users");
  }
  const user = await User.findById(req.params.id);
  if (!user) {
    req.flash("error", "User not found.");
    return res.redirect("/admin/users");
  }
  user.isActive = !user.isActive;
  await user.save();

  if (user.facultyProfile) {
    await Faculty.findByIdAndUpdate(user.facultyProfile, { isActive: user.isActive }).catch(() => {});
  }

  await createNotification({
    recipientId: user._id,
    title: user.isActive ? "Account Activated" : "Account Deactivated",
    message: user.isActive
      ? "Your Synapse account has been activated by an administrator."
      : "Your Synapse account has been deactivated.",
    type: "account",
  });

  await logActivity({
    user: req.user,
    action: user.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    targetType: "User",
    targetId: user._id,
    details: `${user.email} set to ${user.isActive ? "active" : "inactive"}`,
  });

  req.flash("success", `User ${user.name} is now ${user.isActive ? "active" : "deactivated"}.`);
  res.redirect("/admin/users");
});

export const updateUserRole = catchAsync(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    req.flash("error", "You cannot change your own role.");
    return res.redirect("/admin/users");
  }
  const newRole = req.body.role;
  if (!["student", "faculty", "admin"].includes(newRole)) {
    req.flash("error", "Invalid role selected.");
    return res.redirect("/admin/users");
  }
  const user = await User.findByIdAndUpdate(req.params.id, { role: newRole }, { new: true });
  if (user) {
    await logActivity({
      user: req.user,
      action: "USER_ROLE_CHANGED",
      targetType: "User",
      targetId: user._id,
      details: `${user.email} role changed to ${newRole}`,
    });
    req.flash("success", `${user.name}'s role updated to ${newRole}.`);
  }
  res.redirect("/admin/users");
});

export const deleteUser = catchAsync(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    req.flash("error", "You cannot delete your own account.");
    return res.redirect("/admin/users");
  }
  const user = await User.findByIdAndDelete(req.params.id);
  if (user) {
    await logActivity({
      user: req.user,
      action: "USER_DELETED",
      targetType: "User",
      targetId: user._id,
      details: `Deleted ${user.email} (${user.role})`,
    });
    req.flash("success", `Deleted user ${user.name}.`);
  }
  res.redirect("/admin/users");
});

export const renderContributions = catchAsync(async (req, res) => {
  const statusFilter = req.query.status || "pending";
  const query = statusFilter === "all" ? {} : { status: statusFilter };

  const [notes, pyqs] = await Promise.all([
    Note.find(query).sort({ createdAt: -1 }).lean(),
    Pyq.find(query).sort({ createdAt: -1 }).lean(),
  ]);

  res.render("admin/contributions.ejs", {
    title: "Contribution Moderation",
    notes,
    pyqs,
    statusFilter,
  });
});

export const approveContribution = catchAsync(async (req, res) => {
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
      message: `Your ${req.params.type === "pyq" ? "question paper" : "notes"} "${item.title || item.subject}" has been approved.`,
      type: "contribution_approved",
      link: `/resources/${req.params.type}/${item._id}`,
    });
    await logActivity({
      user: req.user,
      action: "ADMIN_APPROVED_CONTRIBUTION",
      targetType: req.params.type,
      targetId: item._id,
      details: item.title || item.subject,
    });
  }
  req.flash("success", "Contribution approved and published!");
  res.redirect("/admin/contributions");
});

export const rejectContribution = catchAsync(async (req, res) => {
  const Model = req.params.type === "pyq" ? Pyq : Note;
  const reason = String(req.body.reason || "Rejected by moderator.").trim();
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
      title: "Contribution Rejected",
      message: `Your submission "${item.title || item.subject}" was rejected. Reason: ${reason}`,
      type: "contribution_rejected",
      link: "/student/contributions",
    });
    await logActivity({
      user: req.user,
      action: "ADMIN_REJECTED_CONTRIBUTION",
      targetType: req.params.type,
      targetId: item._id,
      details: `${item.title || item.subject} — ${reason}`,
    });
  }
  req.flash("success", "Contribution rejected and contributor notified.");
  res.redirect("/admin/contributions");
});

export const renderResources = catchAsync(async (req, res) => {
  const [notes, pyqs] = await Promise.all([
    Note.find({}).sort({ createdAt: -1 }).lean(),
    Pyq.find({}).sort({ createdAt: -1 }).lean(),
  ]);
  res.render("admin/resources.ejs", {
    title: "Resource Management",
    notes,
    pyqs,
  });
});

export const deleteResource = catchAsync(async (req, res) => {
  const Model = req.params.type === "pyq" ? Pyq : Note;
  const item = await Model.findByIdAndDelete(req.params.id);
  if (item) {
    await logActivity({
      user: req.user,
      action: "ADMIN_DELETED_RESOURCE",
      targetType: req.params.type,
      targetId: req.params.id,
      details: item.title || item.subject,
    });
    req.flash("success", "Resource deleted from library.");
  }
  res.redirect("/admin/resources");
});

export const resolveReports = catchAsync(async (req, res) => {
  const Model = req.params.type === "pyq" ? Pyq : Note;
  const item = await Model.findById(req.params.id);
  if (item) {
    item.reports.forEach((r) => {
      r.status = "resolved";
    });
    await item.save();
    await logActivity({
      user: req.user,
      action: "REPORTS_RESOLVED",
      targetType: req.params.type,
      targetId: item._id,
      details: `Resolved reports for ${item.title || item.subject}`,
    });
    req.flash("success", "Reports marked as resolved.");
  }
  res.redirect("/admin/resources");
});

export const renderAcademics = catchAsync(async (req, res) => {
  const [departments, subjects] = await Promise.all([
    Department.find({}).sort({ name: 1 }).lean(),
    Subject.find({}).sort({ semester: 1, code: 1 }).lean(),
  ]);
  res.render("admin/academics.ejs", {
    title: "Departments & Subjects",
    departments,
    subjects,
  });
});

export const createDepartment = catchAsync(async (req, res) => {
  const { name, code, hodName, description } = req.body;
  if (!name || !code) {
    req.flash("error", "Department name and code are required.");
    return res.redirect("/admin/academics");
  }
  await Department.create({
    name: name.trim(),
    code: code.trim().toUpperCase(),
    hodName: String(hodName || "").trim(),
    description: String(description || "").trim(),
    isActive: true,
  });
  await logActivity({
    user: req.user,
    action: "DEPARTMENT_CREATED",
    targetType: "Department",
    details: `${name} (${code})`,
  });
  req.flash("success", "Department added!");
  res.redirect("/admin/academics");
});

export const deleteDepartment = catchAsync(async (req, res) => {
  await Department.findByIdAndDelete(req.params.id);
  req.flash("success", "Department removed.");
  res.redirect("/admin/academics");
});

export const createSubject = catchAsync(async (req, res) => {
  const { code, name, department, semester, category, credits } = req.body;
  if (!code || !name || !category) {
    req.flash("error", "Subject code, name, and category are required.");
    return res.redirect("/admin/academics");
  }
  await Subject.create({
    code: code.trim().toUpperCase(),
    name: name.trim(),
    department: String(department || "").trim(),
    semester: Number(semester) || 1,
    category,
    credits: Number(credits) || 3,
  });
  await logActivity({
    user: req.user,
    action: "SUBJECT_CREATED",
    targetType: "Subject",
    details: `${code} — ${name}`,
  });
  req.flash("success", "Subject added!");
  res.redirect("/admin/academics");
});

export const deleteSubject = catchAsync(async (req, res) => {
  await Subject.findByIdAndDelete(req.params.id);
  req.flash("success", "Subject removed.");
  res.redirect("/admin/academics");
});

export const renderFacultyManager = catchAsync(async (req, res) => {
  const [faculties, departments] = await Promise.all([
    Faculty.find({}).sort({ name: 1 }).lean(),
    getActiveDepartments(),
  ]);
  res.render("admin/faculty.ejs", {
    title: "Faculty Directory CMS",
    faculties,
    departments,
  });
});

export const createFacultyEntry = catchAsync(async (req, res) => {
  const {
    name,
    email,
    facultyId,
    department,
    designation,
    specialization,
    subjects,
    bio,
    photoUrl,
    createAccount,
    tempPassword,
  } = req.body;

  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanFacId = String(facultyId || "").trim().toUpperCase();
  if (!name || !cleanEmail || !cleanFacId || !department) {
    req.flash("error", "Name, email, faculty ID, and department are required.");
    return res.redirect("/admin/faculty");
  }

  const qr = await generateQrDataUrl(`SYNAPSE:FACULTY:${cleanFacId}`);
  const faculty = await Faculty.create({
    name: name.trim(),
    email: cleanEmail,
    facultyId: cleanFacId,
    department: department.trim(),
    designation: String(designation || "Assistant Professor").trim(),
    specialization: String(specialization || "").trim(),
    bio: String(bio || "").trim(),
    photoUrl: req.file?.path || String(photoUrl || "").trim(),
    subjects: String(subjects || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    faculty_qr: qr,
    isActive: true,
  });

  if (createAccount === "on" && tempPassword && tempPassword.length >= 6) {
    const existingUser = await User.findOne({ email: cleanEmail });
    if (!existingUser) {
      const u = new User({
        name: faculty.name,
        email: cleanEmail,
        facultyId: cleanFacId,
        role: "faculty",
        department: faculty.department,
        facultyProfile: faculty._id,
        qrCodeString: qr,
        isActive: true,
        isEmailVerified: true,
      });
      await u.setPassword(tempPassword);
      await u.save();
      faculty.user = u._id;
      await faculty.save();
    }
  }

  await logActivity({
    user: req.user,
    action: "FACULTY_ADDED",
    targetType: "Faculty",
    targetId: faculty._id,
    details: `${faculty.name} (${faculty.facultyId})`,
  });

  req.flash("success", `Faculty member ${faculty.name} added to directory.`);
  res.redirect("/admin/faculty");
});

export const updateFacultyEntry = catchAsync(async (req, res) => {
  const { name, email, department, designation, specialization, subjects, bio, photoUrl } = req.body;
  const faculty = await Faculty.findById(req.params.id);
  if (!faculty) {
    req.flash("error", "Faculty entry not found.");
    return res.redirect("/admin/faculty");
  }

  if (name) faculty.name = name.trim();
  if (email) faculty.email = email.trim().toLowerCase();
  if (department) faculty.department = department.trim();
  if (designation) faculty.designation = designation.trim();
  faculty.specialization = String(specialization || "").trim();
  faculty.bio = String(bio || "").trim();
  if (req.file?.path) faculty.photoUrl = req.file.path;
  else if (photoUrl) faculty.photoUrl = photoUrl.trim();
  faculty.subjects = String(subjects || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  await faculty.save();

  await logActivity({
    user: req.user,
    action: "FACULTY_UPDATED",
    targetType: "Faculty",
    targetId: faculty._id,
    details: `${faculty.name} (${faculty.facultyId})`,
  });

  req.flash("success", `Updated ${faculty.name}.`);
  res.redirect("/admin/faculty");
});

export const deleteFacultyEntry = catchAsync(async (req, res) => {
  const faculty = await Faculty.findByIdAndDelete(req.params.id);
  if (faculty) {
    await logActivity({
      user: req.user,
      action: "FACULTY_DELETED",
      targetType: "Faculty",
      targetId: faculty._id,
      details: faculty.name,
    });
    req.flash("success", `Removed ${faculty.name} from directory.`);
  }
  res.redirect("/admin/faculty");
});

export const renderAnnouncements = catchAsync(async (req, res) => {
  const [announcements, departments] = await Promise.all([
    Announcement.find({}).sort({ pinned: -1, createdAt: -1 }).lean(),
    getActiveDepartments(),
  ]);
  res.render("admin/announcements.ejs", {
    title: "Announcements CMS",
    announcements,
    departments,
  });
});

export const createAnnouncement = catchAsync(async (req, res) => {
  const { title, body, category, targetAudience, targetDepartment, pinned, expiresAt } = req.body;
  const ann = await Announcement.create({
    title: String(title || "").trim(),
    body: String(body || "").trim(),
    category: category || "academic",
    targetAudience: targetAudience || "all",
    targetDepartment: targetAudience === "department" ? String(targetDepartment || "").trim() : "",
    pinned: pinned === "on",
    expiresAt: expiresAt ? new Date(expiresAt) : undefined,
    publishedBy: req.user._id,
    publisherName: req.user.name,
    publisherRole: "admin",
    isActive: true,
  });

  await broadcastNotification({
    targetAudience: ann.targetAudience,
    targetDepartment: ann.targetDepartment,
    title: `Notice: ${ann.title}`,
    message: ann.body.slice(0, 140),
    type: "announcement",
    link: "/announcements",
    excludeUserId: req.user._id,
  });

  await logActivity({
    user: req.user,
    action: "ANNOUNCEMENT_CREATED",
    targetType: "Announcement",
    targetId: ann._id,
    details: ann.title,
  });

  req.flash("success", "Announcement published and users notified!");
  res.redirect("/admin/announcements");
});

export const toggleAnnouncement = catchAsync(async (req, res) => {
  const ann = await Announcement.findById(req.params.id);
  if (ann) {
    ann.isActive = !ann.isActive;
    await ann.save();
    req.flash("success", `Announcement ${ann.isActive ? "activated" : "archived"}.`);
  }
  res.redirect("/admin/announcements");
});

export const deleteAnnouncement = catchAsync(async (req, res) => {
  await Announcement.findByIdAndDelete(req.params.id);
  req.flash("success", "Announcement deleted.");
  res.redirect("/admin/announcements");
});

export const renderCms = catchAsync(async (req, res) => {
  const siteConfig = await getSiteConfig();
  res.render("admin/cms.ejs", {
    title: "Live Homepage CMS & Settings",
    siteConfig,
  });
});

export const updateCms = catchAsync(async (req, res) => {
  const {
    heroKicker,
    heroDateLabel,
    heroTitleLine1,
    heroTitleAccent,
    heroDescription,
    aboutTitle,
    aboutDescription,
    b1Tag,
    b1Title,
    b1Desc,
    b2Tag,
    b2Title,
    b2Desc,
    b3Tag,
    b3Title,
    b3Desc,
    allowStudentRegistration,
    allowFacultyRegistration,
    autoApproveFacultyUploads,
    maintenanceMode,
  } = req.body;

  const update = {
    heroKicker: String(heroKicker || "").trim(),
    heroDateLabel: String(heroDateLabel || "").trim(),
    heroTitleLine1: String(heroTitleLine1 || "").trim(),
    heroTitleAccent: String(heroTitleAccent || "").trim(),
    heroDescription: String(heroDescription || "").trim(),
    aboutTitle: String(aboutTitle || "").trim(),
    aboutDescription: String(aboutDescription || "").trim(),
    bulletinItems: [
      { tag: b1Tag || "01 / DISCOVER", title: b1Title || "", description: b1Desc || "" },
      { tag: b2Tag || "02 / CONTRIBUTE", title: b2Title || "", description: b2Desc || "" },
      { tag: b3Tag || "03 / CONNECT", title: b3Title || "", description: b3Desc || "" },
    ],
    allowStudentRegistration: allowStudentRegistration === "on",
    allowFacultyRegistration: allowFacultyRegistration === "on",
    autoApproveFacultyUploads: autoApproveFacultyUploads === "on",
    maintenanceMode: maintenanceMode === "on",
    updatedBy: req.user._id,
  };

  await SiteConfig.findOneAndUpdate({ key: "main" }, update, { upsert: true, new: true });

  await logActivity({
    user: req.user,
    action: "CMS_UPDATED",
    targetType: "SiteConfig",
    details: "Updated homepage CMS & platform settings",
  });

  req.flash("success", "Homepage content and platform settings updated live!");
  res.redirect("/admin/cms");
});

export const renderLogs = catchAsync(async (req, res) => {
  const logs = await ActivityLog.find({}).sort({ createdAt: -1 }).limit(100).lean();
  res.render("admin/logs.ejs", {
    title: "Activity & Moderation Logs",
    logs,
  });
});

const adminController = {
  renderDashboard,
  renderUsers,
  createUser,
  toggleUserActive,
  updateUserRole,
  deleteUser,
  renderContributions,
  approveContribution,
  rejectContribution,
  renderResources,
  deleteResource,
  resolveReports,
  renderAcademics,
  createDepartment,
  deleteDepartment,
  createSubject,
  deleteSubject,
  renderFacultyManager,
  createFacultyEntry,
  updateFacultyEntry,
  deleteFacultyEntry,
  renderAnnouncements,
  createAnnouncement,
  toggleAnnouncement,
  deleteAnnouncement,
  renderCms,
  updateCms,
  renderLogs,
};

export default adminController;
