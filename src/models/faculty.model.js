import mongoose from "mongoose";

const Schema = mongoose.Schema;

const qualification = new Schema({
  degree: String,
  institution: String,
  year_of_passing: Number,
  grade: String,
});

const FacultySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    department: { type: String, required: true, trim: true },
    facultyId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    designation: { type: String, trim: true, default: "Assistant Professor" },
    photoUrl: { type: String, trim: true },
    phone: { type: String, trim: true },
    specialization: { type: String, trim: true },
    bio: { type: String, trim: true, maxlength: 1000 },
    qualification: [qualification],
    subjects: [{ type: String, trim: true }],
    achievements: [{ type: String, trim: true }],
    paper_published: [
      {
        url: String,
        filename: String,
      },
    ],
    faculty_qr: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Faculty = mongoose.model("Faculty", FacultySchema);
export default Faculty;