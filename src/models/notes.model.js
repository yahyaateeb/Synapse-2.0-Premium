import mongoose from "mongoose";

const Schema = mongoose.Schema;

const RatingSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, trim: true },
    value: { type: Number, min: 1, max: 5, required: true },
    review: { type: String, trim: true, maxlength: 600 },
  },
  { timestamps: true }
);

const CommentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true, trim: true },
    userRole: { type: String, enum: ["student", "faculty", "admin"], default: "student" },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

const ReportSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, trim: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: ["open", "resolved"], default: "open" },
  },
  { timestamps: true }
);

const NotesSchema = new Schema(
  {
    title: { type: String, trim: true },
    description: { type: String, trim: true, maxlength: 1000 },
    subcode: { type: String, trim: true, uppercase: true },
    pdf: {
      url: String,
      filename: String,
    },
    subject: { type: String, trim: true },
    department: { type: String, trim: true, default: "General" },
    academicYear: { type: String, trim: true },
    semester: {
      type: String,
      enum: ["1", "2", "3", "4", "5", "6", "7", "8"],
    },
    module: {
      type: String,
      enum: ["1", "2", "3", "4", "5"],
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
    },
    rejectionReason: { type: String, trim: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User" },
    uploaderName: { type: String, trim: true, default: "Campus Contributor" },
    uploaderRole: { type: String, enum: ["student", "faculty", "admin"], default: "student" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    downloads: { type: Number, default: 0 },
    ratings: [RatingSchema],
    averageRating: { type: Number, default: 0 },
    comments: [CommentSchema],
    reports: [ReportSchema],
  },
  { timestamps: true }
);

NotesSchema.index({ status: 1, department: 1, semester: 1 });
NotesSchema.index({ subject: "text", subcode: "text", title: "text", description: "text" });

const Note = mongoose.model("Note", NotesSchema);
export default Note;