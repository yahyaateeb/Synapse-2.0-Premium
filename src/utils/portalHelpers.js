import QRCode from "qrcode";
import SiteConfig from "../models/siteConfig.model.js";
import Department from "../models/department.model.js";
import ActivityLog from "../models/activityLog.model.js";
import Notification from "../models/notification.model.js";
import User from "../models/user.model.js";

const DEFAULT_DEPARTMENTS = [
  { name: "Computer Science and Engineering", code: "CSE", hodName: "Department Head" },
  { name: "Computer Science and Design", code: "CSD", hodName: "Department Head" },
  { name: "Information Science and Engineering", code: "ISE", hodName: "Department Head" },
  { name: "Electronics and Communication Engineering", code: "ECE", hodName: "Department Head" },
  { name: "Mechanical Engineering", code: "ME", hodName: "Department Head" },
  { name: "Civil Engineering", code: "CE", hodName: "Department Head" },
  { name: "Electrical and Electronics Engineering", code: "EEE", hodName: "Department Head" },
];

export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getDashboardPath(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "faculty") return "/faculty-portal/dashboard";
  return "/student/dashboard";
}

let siteConfigCache = null;
let siteConfigCacheAt = 0;
const SITE_CONFIG_CACHE_MS = 30_000;

export async function getSiteConfig({ forceRefresh = false } = {}) {
  if (!forceRefresh && siteConfigCache && Date.now() - siteConfigCacheAt < SITE_CONFIG_CACHE_MS) return siteConfigCache;
  try {
    let config = await SiteConfig.findOne({ key: "main" }).lean();
    if (!config) {
      const created = await SiteConfig.create({ key: "main" });
      config = created.toObject();
    }
    siteConfigCache = config;
    siteConfigCacheAt = Date.now();
    return config;
  } catch (err) {
    return siteConfigCache || {
      key: "main",
      heroKicker: "YOUR CAMPUS, CONNECTED",
      heroDateLabel: "THE SYNAPSE EXPERIENCE",
      heroTitleLine1: "Make space for",
      heroTitleAccent: "what’s next.",
      heroDescription:
        "A thoughtful space for your academics, shared knowledge and the people who make campus life better.",
      bulletinItems: [
        {
          tag: "01 / DISCOVER",
          title: "Explore the notes library",
          description: "Browse subject notes and shared learning resources.",
        },
        {
          tag: "02 / CONTRIBUTE",
          title: "Make learning collaborative",
          description: "Upload notes and previous year question papers.",
        },
        {
          tag: "03 / CONNECT",
          title: "Your academic space, together",
          description: "Use Synapse to bring your campus resources into one place.",
        },
      ],
      aboutTitle: "Built for campus academic collaboration.",
      aboutDescription:
        "Synapse 2.0 unifies notes, previous year question papers, faculty directories, academic results, and collaborative moderation.",
      allowStudentRegistration: true,
      allowFacultyRegistration: false,
      autoApproveFacultyUploads: true,
      maintenanceMode: false,
    };
  }
}

export async function getActiveDepartments() {
  try {
    let depts = await Department.find({ isActive: true }).sort({ name: 1 }).lean();
    if (!depts || depts.length === 0) {
      const total = await Department.countDocuments();
      if (total === 0) {
        await Department.insertMany(DEFAULT_DEPARTMENTS, { ordered: false }).catch(() => {});
        depts = await Department.find({ isActive: true }).sort({ name: 1 }).lean();
      }
    }
    return depts;
  } catch (err) {
    return DEFAULT_DEPARTMENTS;
  }
}

export async function logActivity({ user, action, targetType = "", targetId = "", details = "" }) {
  try {
    await ActivityLog.create({
      actor: user?._id || undefined,
      actorName: user?.name || "System",
      actorRole: user?.role || "system",
      action,
      targetType,
      targetId: targetId ? String(targetId) : "",
      details,
    });
  } catch (err) {
    console.error("ActivityLog error:", err.message);
  }
}

export async function createNotification({ recipientId, title, message, type = "system", link = "/notifications" }) {
  if (!recipientId) return;
  try {
    await Notification.create({
      recipient: recipientId,
      title,
      message,
      type,
      link,
    });
  } catch (err) {
    console.error("Notification create error:", err.message);
  }
}

export async function broadcastNotification({
  targetAudience = "all",
  targetDepartment = "",
  title,
  message,
  type = "announcement",
  link = "/announcements",
  excludeUserId = null,
}) {
  try {
    const query = { isActive: true };
    if (targetAudience === "students") query.role = "student";
    else if (targetAudience === "faculty") query.role = "faculty";
    else if (targetAudience === "department" && targetDepartment) query.department = targetDepartment;

    const users = await User.find(query).select("_id").lean();
    const docs = users
      .filter((u) => !excludeUserId || String(u._id) !== String(excludeUserId))
      .map((u) => ({
        recipient: u._id,
        title,
        message,
        type,
        link,
      }));

    if (docs.length > 0) {
      await Notification.insertMany(docs, { ordered: false });
    }
  } catch (err) {
    console.error("Broadcast notification error:", err.message);
  }
}

export async function generateQrDataUrl(text) {
  try {
    return await QRCode.toDataURL(String(text || "SYNAPSE"), {
      width: 220,
      margin: 1,
      color: { dark: "#321522", light: "#FFFFFF" },
    });
  } catch (err) {
    return "";
  }
}
