import express from "express";
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import adminController from "../controllers/admin.controller.js";
import middleware from "../middleware.js";
import cloud from "../cloudinary/index.js";

const { cloudinary } = cloud;
const router = express.Router();

const facultyPhotoStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "faculty_photos",
    allowedFormats: ["jpg", "jpeg", "png", "webp"],
    public_id: (req, file) => `faculty-cms-${Date.now()}`,
  },
});

const uploadFacultyPhoto = multer({
  storage: facultyPhotoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(middleware.isAdmin);

router.get("/dashboard", adminController.renderDashboard);

router.get("/users", adminController.renderUsers);
router.post("/users/create", adminController.createUser);
router.post("/users/:id/toggle-active", adminController.toggleUserActive);
router.post("/users/:id/role", adminController.updateUserRole);
router.post("/users/:id/delete", adminController.deleteUser);

router.get("/contributions", adminController.renderContributions);
router.post("/contributions/:type/:id/approve", adminController.approveContribution);
router.post("/contributions/:type/:id/reject", adminController.rejectContribution);

router.get("/resources", adminController.renderResources);
router.post("/resources/:type/:id/delete", adminController.deleteResource);
router.post("/resources/:type/:id/resolve-reports", adminController.resolveReports);

router.get("/academics", adminController.renderAcademics);
router.post("/departments", adminController.createDepartment);
router.post("/departments/:id/delete", adminController.deleteDepartment);
router.post("/subjects", adminController.createSubject);
router.post("/subjects/:id/delete", adminController.deleteSubject);

router.get("/faculty", adminController.renderFacultyManager);
router.post("/faculty", uploadFacultyPhoto.single("photo"), adminController.createFacultyEntry);
router.post("/faculty/:id/update", uploadFacultyPhoto.single("photo"), adminController.updateFacultyEntry);
router.post("/faculty/:id/delete", adminController.deleteFacultyEntry);

router.get("/announcements", adminController.renderAnnouncements);
router.post("/announcements", adminController.createAnnouncement);
router.post("/announcements/:id/toggle", adminController.toggleAnnouncement);
router.post("/announcements/:id/delete", adminController.deleteAnnouncement);

router.get("/cms", adminController.renderCms);
router.post("/cms", adminController.updateCms);

router.get("/logs", adminController.renderLogs);

export default router;
