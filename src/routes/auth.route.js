import express from "express";
import passport from "passport";
import authController from "../controllers/auth.controllers.js";
import middleware from "../middleware.js";

const router = express.Router();

router
  .route("/login")
  .get(authController.renderlogin)
  .post(
    middleware.storeReturnTo,
    (req, res, next) => {
      // Support both 'identifier' and legacy 'usn' field names
      if (!req.body.identifier && req.body.usn) {
        req.body.identifier = req.body.usn;
      }
      if (!req.body.identifier && req.body.email) {
        req.body.identifier = req.body.email;
      }
      next();
    },
    passport.authenticate("local", {
      failureFlash: true,
      failureRedirect: "/login",
    }),
    authController.login
  );

router
  .route("/register")
  .get(authController.rendersignup)
  .post(authController.registerUser);

router.get("/logout", authController.logout);
router.post("/logout", authController.logout);

router
  .route("/forgot-password")
  .get(authController.renderForgotPassword)
  .post(authController.handleForgotPassword);

router
  .route("/reset-password/:token")
  .get(authController.renderResetPassword)
  .post(authController.handleResetPassword);

router.get("/verify-email/:token", authController.verifyEmail);

export default router;
