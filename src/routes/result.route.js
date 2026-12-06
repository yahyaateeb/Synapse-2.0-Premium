import express from "express";
import result from "../controllers/result.controller.js";
import middleware from "../middleware.js";

const router = express.Router();

router
  .route("/result")
  .get(middleware.isLoggedIn, result.renderSearch)
  .post(middleware.isLoggedIn, result.findResult);

export default router;