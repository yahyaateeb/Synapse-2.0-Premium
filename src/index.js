import "dotenv/config";
import express from "express";
import path, { dirname } from "path";
import { fileURLToPath } from "url";
import ejsMate from "ejs-mate";
import MongoDBStore from "connect-mongo";
import session from "express-session";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import cookieParser from "cookie-parser";
import flash from "connect-flash";
import methodOverride from "method-override";

import User from "./models/user.model.js";
import Student from "./models/student.model.js";
import Notification from "./models/notification.model.js";
import middleware from "./middleware.js";
import { getSiteConfig, generateQrDataUrl } from "./utils/portalHelpers.js";

import authRouter from "./routes/auth.route.js";
import StudentRouter from "./routes/student.route.js";
import ResourceRouter from "./routes/resources.route.js";
import SubjectRegisterRoute from "./routes/SubjectRegistration.js";
import FacultyInfoRoute from "./routes/faculty.route.js";
import ContributeRouter from "./routes/contribute.route.js";
import resultRoute from "./routes/result.route.js";
import adminRouter from "./routes/admin.route.js";
import studentController from "./controllers/student.controller.js";
import campusChatRouter from "./routes/campus-chat.route.js";
import searchRouter from "./routes/search.route.js";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("trust proxy", 1);

// Security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(express.json({ limit: "2mb" }));
app.use(methodOverride("_method"));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// Diagnostic endpoint: works even if the session store or database is down.
// Open https://<your-site>/health after deploying to see exactly what is wrong.
app.get("/health", (req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  const has = (k) => Boolean(process.env[k]);
  const dbState = states[mongoose.connection.readyState] || "unknown";
  const ok = dbState === "connected" && has("DB_URI") && has("SESSION_SECRET");
  res.status(ok ? 200 : 503).set("Cache-Control", "no-store").json({
    ok,
    database: dbState,
    env: {
      DB_URI: has("DB_URI"),
      SESSION_SECRET: has("SESSION_SECRET"),
      CLOUD_NAME: has("CLOUD_NAME"),
      CLOUD_KEY: has("CLOUD_KEY"),
      CLOUD_SECRET: has("CLOUD_SECRET"),
      NODE_ENV: process.env.NODE_ENV || null,
    },
    node: process.version,
    region: process.env.VERCEL_REGION || null,
    time: new Date().toISOString(),
  });
});

const mongoURI = process.env.DB_URI;
let store;
if (mongoURI) {
  store = MongoDBStore.create({
    mongoUrl: mongoURI,
    collectionName: "sessions",
    touchAfter: 24 * 3600,
    mongoOptions: { serverSelectionTimeoutMS: 7000, connectTimeoutMS: 7000, maxPoolSize: 3 },
  });
  store.on("error", (err) => {
    console.error("Session store error:", err.message);
  });
}

const sessionConfig = {
  name: "synapse.sid",
  secret: process.env.SESSION_SECRET || "synapse-development-secret-change-before-deploy",
  resave: false,
  saveUninitialized: false,
  ...(store ? { store } : {}),
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  },
};

app.use(session(sessionConfig));
app.use(flash());
app.use(middleware.attachCsrf);

app.use(passport.initialize());
app.use(passport.session());

// Unified Passport LocalStrategy (supports User by email/USN/facultyId + legacy Student migration)
passport.use(
  new LocalStrategy(
    { usernameField: "identifier", passwordField: "password" },
    async (identifier, password, done) => {
      try {
        const raw = String(identifier || "").trim();
        if (!raw || !password) {
          return done(null, false, { message: "Please enter your email/USN and password." });
        }

        const lower = raw.toLowerCase();
        const upper = raw.toUpperCase();

        let user = await User.findOne({
          $or: [{ email: lower }, { usn: upper }, { facultyId: upper }],
        });

        if (user) {
          if (user.isActive === false) {
            return done(null, false, {
              message: "Your account is deactivated. Please contact an administrator.",
            });
          }
          const valid = await user.verifyPassword(password);
          if (!valid) {
            return done(null, false, { message: "Invalid credentials. Please try again." });
          }
          return done(null, user);
        }

        // Fallback: legacy Student collection (passport-local-mongoose)
        const legacyAuth = Student.authenticate();
        legacyAuth(upper, password, async (err, studentUser, info) => {
          if (err) return done(err);
          if (!studentUser) {
            return done(null, false, {
              message: info?.message || "Invalid USN/email or password.",
            });
          }

          // Seamlessly migrate legacy Student into unified User collection
          try {
            const existingByEmail = await User.findOne({
              email: String(studentUser.email || `${upper.toLowerCase()}@synapse.local`).toLowerCase(),
            });
            if (existingByEmail) {
              return done(null, existingByEmail);
            }
            const qrData =
              studentUser.qrCodeString ||
              (await generateQrDataUrl(`SYNAPSE:STUDENT:${studentUser.usn}`));

            const migrated = new User({
              name: studentUser.name,
              email: String(studentUser.email || `${upper.toLowerCase()}@synapse.local`).toLowerCase(),
              usn: studentUser.usn,
              role: "student",
              department: studentUser.department || "Computer Science and Engineering",
              currentSemester: studentUser.currentSemester || 1,
              phone: studentUser.phone,
              qrCodeString: qrData,
              studentProfile: studentUser._id,
              registeredSubjects: studentUser.registeredSubjects || [],
              isActive: true,
            });
            await migrated.setPassword(password);
            await migrated.save();
            return done(null, migrated);
          } catch (migErr) {
            // If migration fails, still authenticate legacy student safely
            studentUser.role = "student";
            return done(null, studentUser);
          }
        });
      } catch (error) {
        return done(error);
      }
    }
  )
);

passport.serializeUser((user, done) => {
  const model = user.constructor?.modelName || (user.role ? "User" : "Student");
  done(null, { id: String(user._id), model });
});

passport.deserializeUser(async (payload, done) => {
  try {
    if (typeof payload === "string") {
      const u = (await User.findById(payload).lean()) || (await Student.findById(payload).lean());
      if (u && !u.role) u.role = "student";
      return done(null, u || false);
    }
    const { id, model } = payload || {};
    let user = null;
    if (model === "Student") {
      user = await Student.findById(id).lean();
      if (user) user.role = "student";
    } else {
      user = await User.findById(id).lean();
      if (!user) {
        user = await Student.findById(id).lean();
        if (user) user.role = "student";
      }
    }
    if (!user || user.isActive === false) return done(null, false);
    return done(null, user);
  } catch (err) {
    return done(err);
  }
});

// Global template locals
app.use(async (req, res, next) => {
  res.locals.currentUser = req.user || null;
  res.locals.success = req.flash("success");
  res.locals.error = req.flash("error");
  res.locals.isRegistered = Boolean(
    req.session?.isRegistered || (req.user?.registeredSubjects && req.user.registeredSubjects.length > 0)
  );
  res.locals.currentPath = req.path;

  try {
    const configPromise = getSiteConfig();
    const countPromise = req.user && req.user._id
      ? Notification.countDocuments({ recipient: req.user._id, isRead: false }).maxTimeMS(2500)
      : Promise.resolve(0);
    const [config, unreadCount] = await Promise.all([configPromise, countPromise]);
    res.locals.siteConfig = config;
    res.locals.unreadNotificationsCount = unreadCount;
  } catch (e) {
    res.locals.siteConfig = null;
    res.locals.unreadNotificationsCount = 0;
  }
  next();
});

// Routes
app.get("/", studentController.renderHome);
app.use("/", authRouter);
app.use("/", StudentRouter);
app.use("/", ResourceRouter);
app.use("/", SubjectRegisterRoute);
app.use("/", FacultyInfoRoute);
app.use("/", ContributeRouter);
app.use("/", resultRoute);
app.use("/admin", adminRouter);
app.use("/campus-chat", campusChatRouter);
app.use("/search", searchRouter);

app.use((req, res) => {
  res.status(404).render("notfound.ejs", { title: "Page Not Found" });
});

app.use((err, req, res, next) => {
  const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
  console.error(`Unhandled Express error [${ref}] ${req.method} ${req.originalUrl}:`, err);
  if (res.headersSent) return next(err);
  const msg = String(err?.message || "");
  const isDb = /mongo|buffering|timed out|ECONNREFUSED|ENOTFOUND|server selection/i.test(`${err?.name} ${msg}`);
  const status = isDb ? 503 : err.status || 500;
  res.status(status).render("error.ejs", {
    title: isDb ? "Service temporarily unavailable" : "Something went wrong",
    status,
    isDb,
    ref,
    detail: process.env.NODE_ENV === "production" ? null : msg,
  });
});

export default app;
