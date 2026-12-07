import Result from "../models/result.model.js";
import Student from "../models/student.model.js";

const renderSearch = (req, res) => {
  res.render("result/searchResult.ejs", { title: "Check Academic Results" });
};

const findResult = async (req, res) => {
  try {
    const usn = String(req.body.usn || "").trim().toUpperCase();
    if (!usn) {
      req.flash("error", "Please enter a valid USN.");
      return res.redirect("/result");
    }

    const studentDoc = await Student.findOne({ usn }).lean();
    const resultDoc = studentDoc
      ? await Result.findOne({ student: studentDoc._id }).sort({ semester: -1 }).lean()
      : await Result.findOne({ usn }).lean();

    if (resultDoc) {
      return res.render("result/result.ejs", {
        title: `Result — ${usn}`,
        student: { ...(studentDoc || {}), ...resultDoc, name: studentDoc?.name || resultDoc.name || usn, usn },
      });
    }

    req.flash("error", "No results found for that USN.");
    return res.redirect("/result");
  } catch (err) {
    console.error("Result lookup error:", err);
    req.flash("error", "Unable to look up result right now.");
    return res.redirect("/result");
  }
};

const result = {
  renderSearch,
  findResult,
};
export default result;