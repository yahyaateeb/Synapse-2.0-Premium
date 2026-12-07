import express from "express";
import resourcecontroller from "../controllers/resources.controllers.js";
import middleware from "../middleware.js";

const router = express.Router();

router
  .route("/pyqs")
  .get(resourcecontroller.renderpyq)
  .post(resourcecontroller.renderpyq);

router
  .route("/notes")
  .get(resourcecontroller.rendernotes)
  .post(resourcecontroller.rendernotes);

router.get("/resources/:type/:id", resourcecontroller.viewResource);
router.get("/resources/:type/:id/download", resourcecontroller.downloadResource);

router.post("/resources/:type/:id/bookmark", middleware.isLoggedIn, resourcecontroller.toggleBookmark);
router.post("/resources/:type/:id/rate", middleware.isLoggedIn, resourcecontroller.rateResource);
router.post("/resources/:type/:id/comment", middleware.isLoggedIn, resourcecontroller.commentResource);
router.post("/resources/:type/:id/report", middleware.isLoggedIn, resourcecontroller.reportResource);

export default router;
