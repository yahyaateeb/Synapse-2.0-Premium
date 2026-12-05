import express from "express";
import Subject from "../models/subject.model.js";
import User from "../models/user.model.js";
import Student from "../models/student.model.js";
import middleware from "../middleware.js";

const route = express.Router();

route.get("/my-subs", middleware.isLoggedIn, async (req, res) => {
  try {
    let user = await User.findById(req.user._id).populate("registeredSubjects").lean();
    if (!user || !user.registeredSubjects || user.registeredSubjects.length === 0) {
      if (req.user.usn) {
        const st = await Student.findOne({ usn: req.user.usn }).populate("registeredSubjects").lean();
        if (st && st.registeredSubjects?.length) user = st;
      }
    }
    const subjects = user?.registeredSubjects || [];
    const CoreSubjects = subjects.filter((sub) => sub.category === "CORE");
    const OpenElective = subjects.find((sub) => sub.category === "OPEN_ELECTIVE");
    const ProfessionElective = subjects.find((sub) => sub.category === "PROFESSIONAL_ELECTIVE");

    res.render("RegisteredSubjects.ejs", {
      title: "My Registered Subjects",
      CoreSubjects,
      OpenElective,
      ProfessionElective,
    });
  } catch (err) {
    console.error("Error loading registered subjects:", err);
    req.flash("error", "Unable to load registered subjects.");
    res.redirect("/student/dashboard");
  }
});

route.get("/subject-registration", middleware.isLoggedIn, async (req, res) => {
  try {
    const [CoreSubjects, OpenElectives, ProfessionElectives] = await Promise.all([
      Subject.find({ category: "CORE" }).lean(),
      Subject.find({ category: "OPEN_ELECTIVE" }).lean(),
      Subject.find({ category: "PROFESSIONAL_ELECTIVE" }).lean(),
    ]);
    res.render("SubjectRegistration.ejs", {
      title: "Subject Registration",
      CoreSubjects,
      OpenElectives,
      ProfessionElectives,
    });
  } catch (err) {
    console.error("Error loading subjects:", err);
    req.flash("error", "Failed to load subject registration.");
    res.redirect("/student/dashboard");
  }
});

route.post("/subject-registration", middleware.isLoggedIn, async (req, res) => {
  try {
    const { professional, open } = req.body;
    const [CoreSubjects, OpenElective, ProfessionElective] = await Promise.all([
      Subject.find({ category: "CORE" }).lean(),
      Subject.findOne({ code: open }).lean(),
      Subject.findOne({ code: professional }).lean(),
    ]);

    const subjectIds = CoreSubjects.map((s) => s._id);
    if (OpenElective) subjectIds.push(OpenElective._id);
    if (ProfessionElective) subjectIds.push(ProfessionElective._id);

    const user = await User.findById(req.user._id);
    if (user) {
      user.registeredSubjects = subjectIds;
      await user.save();
      if (user.studentProfile) {
        await Student.findByIdAndUpdate(user.studentProfile, { registeredSubjects: subjectIds }).catch(() => {});
      }
    } else {
      await Student.findByIdAndUpdate(req.user._id, { registeredSubjects: subjectIds });
    }

    req.session.isRegistered = subjectIds.length > 0;
    req.flash("success", "Subjects registered successfully!");
  } catch (e) {
    console.error("Subject registration failed:", e);
    req.flash("error", "Failed to register subjects. Please try again.");
  }
  res.redirect("/my-subs");
});

export default route;