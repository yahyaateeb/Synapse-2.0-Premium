import mongoose from "mongoose";

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    category: {
      type: String,
      enum: ["academic", "exam", "event", "general", "urgent"],
      default: "academic",
    },
    targetAudience: {
      type: String,
      enum: ["all", "students", "faculty", "department"],
      default: "all",
    },
    targetDepartment: { type: String, trim: true, default: "" },
    pinned: { type: Boolean, default: false },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    publisherName: { type: String, trim: true, default: "Administration" },
    publisherRole: { type: String, enum: ["admin", "faculty"], default: "admin" },
    expiresAt: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

announcementSchema.index({ isActive: 1, pinned: -1, createdAt: -1 });

const Announcement = mongoose.model("Announcement", announcementSchema);
export default Announcement;
