import express from "express";
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import contributeController from "../controllers/contribute.controller.js";
import middleware from "../middleware.js";
import cathAsync from "../utils/cathAsync.js";
import cloud from "../cloudinary/index.js";

const { cloudinary } = cloud;
const router = express.Router();

const notesStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "notes_pdfs",
    allowedFormats: ["pdf"],
    resource_type: "auto",
    public_id: (req, file) =>
      `notes-${(req.body.subject || "doc").replace(/[^a-zA-Z0-9_-]/g, "_")}-${Date.now()}`,
  },
});

const uploadNotes = multer({
  storage: notesStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("INVALID_FILE_TYPE"));
  },
});

const handleNotesUpload = (fieldName, redirectPath) => (req, res, next) => {
  uploadNotes.array(fieldName, 1)(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      req.flash("error", "File is too large (Max 10MB).");
      return res.redirect(redirectPath);
    }
    if (err?.message === "INVALID_FILE_TYPE") {
      req.flash("error", "Only PDF files are allowed for Notes.");
      return res.redirect(redirectPath);
    }
    if (err) {
      console.error("Notes Upload Error:", err);
      req.flash("error", "Error uploading file. Check Cloudinary configuration.");
      return res.redirect(redirectPath);
    }
    next();
  });
};

const uploadPyqs = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype === "application/pdf" ||
      file.mimetype.startsWith("image/")
    ) {
      cb(null, true);
    } else {
      cb(new Error("INVALID_FILE_TYPE"));
    }
  },
});

const handlePyqsUpload = (fieldName, redirectPath) => (req, res, next) => {
  uploadPyqs.array(fieldName, 12)(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      req.flash("error", "File is too large (Max 10MB).");
      return res.redirect(redirectPath);
    }
    if (err?.message === "INVALID_FILE_TYPE") {
      req.flash("error", "Only PDF or image files (JPG/PNG) are allowed for PYQs.");
      return res.redirect(redirectPath);
    }
    if (err) {
      console.error("PYQ Upload Error:", err);
      req.flash("error", "Error uploading file.");
      return res.redirect(redirectPath);
    }
    next();
  });
};

router.route("/addpdf").get(contributeController.renderpdf);

router
  .route("/addnotes")
  .get(middleware.isLoggedIn, cathAsync(contributeController.renderAddnotes))
  .post(
    middleware.isLoggedIn,
    handleNotesUpload("notes", "/addnotes"),
    cathAsync(contributeController.Addnotes)
  );

router
  .route("/addpyqs")
  .get(middleware.isLoggedIn, cathAsync(contributeController.renderAddpyqs))
  .post(
    middleware.isLoggedIn,
    handlePyqsUpload("pyqs", "/addpyqs"),
    cathAsync(contributeController.Addpyqs)
  );

export default router;