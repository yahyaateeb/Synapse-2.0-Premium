import express from "express";
import StudentController from "../controllers/student.controller.js";
import middleware from "../middleware.js";

const router = express.Router();

router.get("/home", StudentController.renderHome);
router.get("/academic", StudentController.renderAcademic);
router.get("/about", StudentController.renderAbout);
router.get("/announcements", StudentController.renderAnnouncements);

router.get("/student/dashboard", middleware.isLoggedIn, StudentController.renderStudentDashboard);
router
  .route("/student/profile")
  .get(middleware.isLoggedIn, StudentController.renderProfile)
  .post(middleware.isLoggedIn, StudentController.updateProfile);

router.get("/student/contributions", middleware.isLoggedIn, StudentController.renderMyContributions);
router.get("/bookmarks", middleware.isLoggedIn, StudentController.renderBookmarks);

router.get("/notifications", middleware.isLoggedIn, StudentController.renderNotifications);
router.post("/notifications/:id/read", middleware.isLoggedIn, StudentController.markNotificationRead);
router.get("/notifications/:id/read", middleware.isLoggedIn, StudentController.markNotificationRead);
router.post("/notifications/read-all", middleware.isLoggedIn, StudentController.markAllNotificationsRead);

router.get("/student/:usn", middleware.isLoggedIn, StudentController.FindStudent);

export default router;