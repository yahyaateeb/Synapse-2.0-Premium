import Note from "../models/notes.model.js";
import Pyq from "../models/pyqs.model.js";
import { v2 as cloudinary } from "cloudinary";
import PDFDocument from "pdfkit";
import {
  getActiveDepartments,
  getSiteConfig,
  logActivity,
  broadcastNotification,
} from "../utils/portalHelpers.js";

const renderAddnotes = async (req, res) => {
  const departments = await getActiveDepartments();
  res.render("contribution/notes.ejs", { title: "Contribute Notes", departments });
};

const renderAddpyqs = async (req, res) => {
  const departments = await getActiveDepartments();
  res.render("contribution/pyq.ejs", { title: "Contribute Question Paper", departments });
};

const renderpdf = (req, res) => res.render("contribution/pdf.ejs", { title: "PDF Utilities" });

const Addnotes = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      req.flash("error", "Please select a PDF file to upload.");
      return res.redirect("/addnotes");
    }

    const siteConfig = await getSiteConfig();
    const role = req.user?.role || "student";
    const autoApprove = role === "admin" || (role === "faculty" && siteConfig.autoApproveFacultyUploads !== false);

    const newNote = new Note({
      title: String(req.body.title || `${req.body.subject || "Subject"} Module ${req.body.module || ""}`).trim(),
      description: String(req.body.description || "").trim(),
      subcode: String(req.body.subcode || "").trim().toUpperCase(),
      subject: String(req.body.subject || "").trim(),
      department: String(req.body.department || req.user?.department || "General").trim(),
      academicYear: String(req.body.academicYear || "").trim(),
      semester: req.body.semester,
      module: req.body.module,
      status: autoApprove ? "approved" : "pending",
      uploadedBy: req.user?._id,
      uploaderName: req.user?.name || "Campus Contributor",
      uploaderRole: role,
      pdf: {
        url: req.files[0].path,
        filename: req.files[0].filename,
      },
    });

    await newNote.save();

    await logActivity({
      user: req.user,
      action: autoApprove ? "NOTE_PUBLISHED" : "NOTE_SUBMITTED",
      targetType: "Note",
      targetId: newNote._id,
      details: `${newNote.title} (${newNote.subcode})`,
    });

    if (autoApprove) {
      await broadcastNotification({
        targetAudience: newNote.department && newNote.department !== "General" ? "department" : "students",
        targetDepartment: newNote.department,
        title: "New Notes Published",
        message: `${newNote.title} (${newNote.subcode}) is now available in the Notes Library.`,
        type: "new_resource",
        link: `/resources/note/${newNote._id}`,
        excludeUserId: req.user?._id,
      });
      req.flash("success", "Notes published to the library!");
      return res.redirect("/notes");
    }

    req.flash("success", "Notes submitted for review! You will be notified once approved.");
    return res.redirect("/student/contributions");
  } catch (err) {
    console.error("Error in Addnotes:", err);
    req.flash("error", "Upload failed. Ensure Cloudinary is configured and file is a valid PDF under 10MB.");
    return res.redirect("/addnotes");
  }
};

const Addpyqs = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      req.flash("error", "No files uploaded.");
      return res.redirect("/addpyqs");
    }

    const uploadToCloudinary = (streamOrBuffer) => {
      return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            resource_type: "auto",
            folder: "pyqs_pdfs",
            public_id: `pyq-${(req.body.subject || "paper").replace(/[^a-zA-Z0-9_-]/g, "_")}-${Date.now()}`,
          },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        );

        if (streamOrBuffer.pipe) {
          streamOrBuffer.pipe(uploadStream);
        } else {
          uploadStream.end(streamOrBuffer);
        }
      });
    };

    let uploadPromise;
    if (req.files[0].mimetype === "application/pdf") {
      uploadPromise = uploadToCloudinary(req.files[0].buffer);
    } else {
      const doc = new PDFDocument({ autoFirstPage: false });
      uploadPromise = uploadToCloudinary(doc);
      for (const file of req.files) {
        if (!file.mimetype.startsWith("image/")) continue;
        const img = doc.openImage(file.buffer);
        doc.addPage({ size: [img.width, img.height] });
        doc.image(img, 0, 0);
      }
      doc.end();
    }

    const uploadedFile = await uploadPromise;
    const siteConfig = await getSiteConfig();
    const role = req.user?.role || "student";
    const autoApprove = role === "admin" || (role === "faculty" && siteConfig.autoApproveFacultyUploads !== false);

    const newPyq = new Pyq({
      title: String(req.body.title || `${req.body.subject || "Question Paper"} (${req.body.year || ""})`).trim(),
      description: String(req.body.description || "").trim(),
      subcode: String(req.body.subcode || "").trim().toUpperCase(),
      subject: String(req.body.subject || "").trim(),
      department: String(req.body.department || req.user?.department || "General").trim(),
      semester: req.body.semester,
      year: String(req.body.year || "").trim(),
      examType: req.body.examType || "Main",
      status: autoApprove ? "approved" : "pending",
      uploadedBy: req.user?._id,
      uploaderName: req.user?.name || "Campus Contributor",
      uploaderRole: role,
      pdf: {
        url: uploadedFile.secure_url,
        filename: uploadedFile.public_id,
      },
    });

    await newPyq.save();

    await logActivity({
      user: req.user,
      action: autoApprove ? "PYQ_PUBLISHED" : "PYQ_SUBMITTED",
      targetType: "Pyq",
      targetId: newPyq._id,
      details: `${newPyq.title} (${newPyq.subcode})`,
    });

    if (autoApprove) {
      await broadcastNotification({
        targetAudience: newPyq.department && newPyq.department !== "General" ? "department" : "students",
        targetDepartment: newPyq.department,
        title: "New Question Paper Published",
        message: `${newPyq.title} (${newPyq.subcode}) is now available in the PYQ Library.`,
        type: "new_resource",
        link: `/resources/pyq/${newPyq._id}`,
        excludeUserId: req.user?._id,
      });
      req.flash("success", "Question paper published to the library!");
      return res.redirect("/pyqs");
    }

    req.flash("success", "Question paper submitted for review! You will be notified once approved.");
    return res.redirect("/student/contributions");
  } catch (err) {
    console.error("Error in Addpyqs:", err);
    req.flash("error", "Something went wrong during upload. Check file format and Cloudinary configuration.");
    return res.redirect("/addpyqs");
  }
};

const contributeController = {
  renderAddnotes,
  renderAddpyqs,
  Addnotes,
  Addpyqs,
  renderpdf,
};

export default contributeController;