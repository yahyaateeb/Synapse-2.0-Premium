import crypto from "crypto";
import User from "../models/user.model.js";
import Student from "../models/student.model.js";
import Faculty from "../models/faculty.model.js";
import catchAsync from "../utils/cathAsync.js";
import {
  getActiveDepartments,
  getDashboardPath,
  getSiteConfig,
  generateQrDataUrl,
  logActivity,
} from "../utils/portalHelpers.js";

export const rendersignup = catchAsync(async (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return res.redirect(getDashboardPath(req.user.role));
  }
  const [departments, siteConfig] = await Promise.all([
    getActiveDepartments(),
    getSiteConfig(),
  ]);
  res.render("user/signup.ejs", {
    title: "Create Account",
    departments,
    siteConfig,
  });
});

export const renderlogin = (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return res.redirect(getDashboardPath(req.user.role));
  }
  res.render("user/login.ejs", { title: "Sign In" });
};

export const login = catchAsync(async (req, res) => {
  const user = req.user;
  if (!user) {
    req.flash("error", "Invalid credentials. Please try again.");
    return res.redirect("/login");
  }
  if (user.isActive === false) {
    req.logout(() => {});
    req.flash("error", "Your account has been deactivated. Contact an administrator.");
    return res.redirect("/login");
  }

  if (user._id && user.constructor?.modelName === "User") {
    await User.findByIdAndUpdate(user._id, { lastLoginAt: new Date() }).catch(() => {});
  }

  req.session.isRegistered = Boolean(user.registeredSubjects && user.registeredSubjects.length > 0);
  const redirectUrl = res.locals.returnTo || getDashboardPath(user.role || "student");
  delete req.session.returnTo;

  req.flash("success", `Welcome back, ${user.name}!`);
  return res.redirect(redirectUrl);
});

export const registerUser = catchAsync(async (req, res, next) => {
  const siteConfig = await getSiteConfig();
  const {
    username,
    name,
    email,
    password,
    phone,
    usn,
    department,
    currentSemester,
    accountType,
    facultyId,
    designation,
  } = req.body;

  const fullName = String(name || username || "").trim();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedUsn = String(usn || "").trim().toUpperCase();
  const normalizedFacultyId = String(facultyId || "").trim().toUpperCase();

  // Strictly forbid admin self-registration
  const requestedRole = accountType === "faculty" && siteConfig.allowFacultyRegistration ? "faculty" : "student";

  if (requestedRole === "student" && siteConfig.allowStudentRegistration === false) {
    req.flash("error", "Student self-registration is currently disabled by the administrator.");
    return res.redirect("/register");
  }

  if (!fullName || !normalizedEmail || !password || !department) {
    req.flash("error", "Please complete all required registration fields.");
    return res.redirect("/register");
  }
  if (password.length < 6) {
    req.flash("error", "Password must be at least 6 characters long.");
    return res.redirect("/register");
  }
  if (requestedRole === "student" && !normalizedUsn) {
    req.flash("error", "Student USN is required for student registration.");
    return res.redirect("/register");
  }

  const dupQuery = [{ email: normalizedEmail }];
  if (normalizedUsn) dupQuery.push({ usn: normalizedUsn });
  if (normalizedFacultyId) dupQuery.push({ facultyId: normalizedFacultyId });

  const existingUser = await User.findOne({ $or: dupQuery });
  if (existingUser) {
    req.flash("error", "An account with this email, USN, or ID already exists.");
    return res.redirect("/register");
  }

  if (requestedRole === "student") {
    const existingLegacy = await Student.findOne({
      $or: [{ usn: normalizedUsn }, { email: normalizedEmail }],
    });
    if (existingLegacy) {
      req.flash("error", "A student record with this USN or email already exists.");
      return res.redirect("/register");
    }
  }

  const verificationToken = crypto.randomBytes(24).toString("hex");
  const qrData =
    requestedRole === "student"
      ? await generateQrDataUrl(`SYNAPSE:STUDENT:${normalizedUsn}`)
      : await generateQrDataUrl(`SYNAPSE:FACULTY:${normalizedFacultyId || normalizedEmail}`);

  const newUser = new User({
    name: fullName,
    email: normalizedEmail,
    usn: requestedRole === "student" ? normalizedUsn : undefined,
    facultyId: requestedRole === "faculty" ? normalizedFacultyId || `FAC-${Date.now().toString().slice(-5)}` : undefined,
    role: requestedRole,
    department: String(department).trim(),
    currentSemester: requestedRole === "student" ? Math.min(8, Math.max(1, Number(currentSemester) || 1)) : 1,
    phone: String(phone || "").trim(),
    qrCodeString: qrData,
    isActive: requestedRole === "student" ? true : false, // Faculty self-reg requires admin activation
    isEmailVerified: false,
    emailVerificationToken: verificationToken,
  });

  await newUser.setPassword(password);

  if (requestedRole === "student") {
    const studentProfile = await Student.create({
      name: fullName,
      usn: normalizedUsn,
      email: normalizedEmail,
      phone: String(phone || "").trim(),
      department: String(department).trim(),
      currentSemester: newUser.currentSemester,
      qrCodeString: qrData,
    });
    newUser.studentProfile = studentProfile._id;
  } else if (requestedRole === "faculty") {
    const facultyProfile = await Faculty.create({
      user: newUser._id,
      name: fullName,
      email: normalizedEmail,
      department: String(department).trim(),
      facultyId: newUser.facultyId,
      designation: String(designation || "Assistant Professor").trim(),
      phone: String(phone || "").trim(),
      faculty_qr: qrData,
      isActive: false,
    });
    newUser.facultyProfile = facultyProfile._id;
  }

  await newUser.save();

  await logActivity({
    user: newUser,
    action: "USER_REGISTERED",
    targetType: "User",
    targetId: newUser._id,
    details: `${requestedRole.toUpperCase()} registered (${normalizedEmail})`,
  });

  if (requestedRole === "faculty") {
    req.flash("success", "Faculty registration submitted! An administrator will activate your account shortly.");
    return res.redirect("/login");
  }

  req.login(newUser, (err) => {
    if (err) return next(err);
    req.flash("success", `Welcome to Synapse, ${newUser.name}!`);
    return res.redirect("/student/dashboard");
  });
});

export const logout = (req, res, next) => {
  req.logout(function (err) {
    if (err) return next(err);
    if (req.session) req.session.isRegistered = false;
    req.flash("success", "You have been signed out.");
    res.redirect("/home");
  });
};

export const renderForgotPassword = (req, res) => {
  res.render("user/forgot-password.ejs", { title: "Reset Password" });
};

export const handleForgotPassword = catchAsync(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await User.findOne({ email });
  if (user) {
    const rawToken = crypto.randomBytes(24).toString("hex");
    user.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV] Password reset link for ${email}: /reset-password/${rawToken}`);
    }
  }
  req.flash(
    "success",
    "If an account matches that email, password reset instructions have been generated. Contact your administrator if email delivery is not configured."
  );
  res.redirect("/login");
});

export const renderResetPassword = catchAsync(async (req, res) => {
  const hashed = crypto.createHash("sha256").update(req.params.token).digest("hex");
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  });
  if (!user) {
    req.flash("error", "Password reset link is invalid or has expired.");
    return res.redirect("/forgot-password");
  }
  res.render("user/reset-password.ejs", { title: "Set New Password", token: req.params.token });
});

export const handleResetPassword = catchAsync(async (req, res) => {
  const hashed = crypto.createHash("sha256").update(req.params.token).digest("hex");
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  });
  if (!user) {
    req.flash("error", "Password reset link is invalid or has expired.");
    return res.redirect("/forgot-password");
  }
  const { password, confirmPassword } = req.body;
  if (!password || password.length < 6 || password !== confirmPassword) {
    req.flash("error", "Passwords must match and be at least 6 characters.");
    return res.redirect(`/reset-password/${req.params.token}`);
  }
  await user.setPassword(password);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  await logActivity({
    user,
    action: "PASSWORD_RESET",
    targetType: "User",
    targetId: user._id,
    details: "User completed password reset",
  });

  req.flash("success", "Password updated successfully. Please sign in.");
  res.redirect("/login");
});

export const verifyEmail = catchAsync(async (req, res) => {
  const user = await User.findOne({ emailVerificationToken: req.params.token });
  if (!user) {
    req.flash("error", "Verification token is invalid or already used.");
    return res.redirect("/home");
  }
  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  await user.save();
  req.flash("success", "Email verified successfully!");
  res.redirect("/login");
});

const authController = {
  rendersignup,
  renderlogin,
  login,
  logout,
  registerUser,
  renderForgotPassword,
  handleForgotPassword,
  renderResetPassword,
  handleResetPassword,
  verifyEmail,
};

export default authController;