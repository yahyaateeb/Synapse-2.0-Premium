import mongoose from "mongoose";
const schema = new mongoose.Schema({
  alias: { type: String, required: true, maxlength: 32 },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  reportedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  reportCount: { type: Number, default: 0 },
  isHidden: { type: Boolean, default: false, index: true },
}, { timestamps: true });
schema.index({ createdAt: -1 });
export default mongoose.models.CampusChatMessage || mongoose.model("CampusChatMessage", schema);
