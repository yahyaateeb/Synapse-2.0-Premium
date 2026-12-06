import crypto from "crypto";
import { getDashboardPath } from "./utils/portalHelpers.js";

export const storeReturnTo = (req, res, next) => {
  if (req.session && req.session.returnTo) {
    res.locals.returnTo = req.session.returnTo;
  }
  next();
};

export const isLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated || !req.isAuthenticated() || !req.user) {
    if (req.session) req.session.returnTo = req.originalUrl;
    req.flash("error", "Please sign in to continue.");
    return res.redirect("/login");
  }
  if (req.user.isActive === false) {
    req.logout(() => {});
    req.flash("error", "Your account has been deactivated. Please contact an administrator.");
    return res.redirect("/login");
  }
  next();
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.isAuthenticated || !req.isAuthenticated() || !req.user) {
      if (req.session) req.session.returnTo = req.originalUrl;
      req.flash("error", "Please sign in to access this page.");
      return res.redirect("/login");
    }
    if (req.user.isActive === false) {
      req.logout(() => {});
      req.flash("error", "Your account is inactive.");
      return res.redirect("/login");
    }
    const role = req.user.role || "student";
    if (!allowedRoles.includes(role)) {
      req.flash("error", "You do not have permission to access that portal.");
      return res.status(403).redirect(getDashboardPath(role));
    }
    next();
  };
};

export const isAdmin = requireRole("admin");
export const isFacultyOrAdmin = requireRole("faculty", "admin");
export const isStudent = requireRole("student");

export const attachCsrf = (req, res, next) => {
  if (req.session) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(24).toString("hex");
    }
    res.locals.csrfToken = req.session.csrfToken;
  } else {
    res.locals.csrfToken = "";
  }
  next();
};

export const verifyCsrf = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  // Multipart forms are verified after multer parses fields or via query/header
  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("multipart/form-data") && !req.body?._csrf && !req.query?._csrf && !req.headers["x-csrf-token"]) {
    return next();
  }
  const sessionToken = req.session?.csrfToken;
  const submittedToken = req.body?._csrf || req.headers["x-csrf-token"] || req.query?._csrf;
  if (!sessionToken || !submittedToken || sessionToken !== submittedToken) {
    req.flash("error", "Your session form token expired. Please try submitting again.");
    return res.redirect(req.get("Referrer") || "/home");
  }
  next();
};

const middleware = {
  isLoggedIn,
  storeReturnTo,
  requireRole,
  isAdmin,
  isFacultyOrAdmin,
  isStudent,
  attachCsrf,
  verifyCsrf,
};

export default middleware;