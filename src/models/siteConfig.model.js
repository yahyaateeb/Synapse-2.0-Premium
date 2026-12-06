import mongoose from "mongoose";

const BulletinItemSchema = new mongoose.Schema(
  {
    tag: { type: String, trim: true },
    title: { type: String, trim: true },
    description: { type: String, trim: true },
  },
  { _id: false }
);

const siteConfigSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: "main" },
    heroKicker: { type: String, default: "YOUR CAMPUS, CONNECTED" },
    heroDateLabel: { type: String, default: "THE SYNAPSE EXPERIENCE" },
    heroTitleLine1: { type: String, default: "Make space for" },
    heroTitleAccent: { type: String, default: "what’s next." },
    heroDescription: {
      type: String,
      default: "A thoughtful space for your academics, shared knowledge and the people who make campus life better.",
    },
    bulletinItems: {
      type: [BulletinItemSchema],
      default: [
        {
          tag: "01 / DISCOVER",
          title: "Explore the notes library",
          description: "Browse subject notes and shared learning resources.",
        },
        {
          tag: "02 / CONTRIBUTE",
          title: "Make learning collaborative",
          description: "Upload notes and previous year question papers.",
        },
        {
          tag: "03 / CONNECT",
          title: "Your academic space, together",
          description: "Use Synapse to bring your campus resources into one place.",
        },
      ],
    },
    aboutTitle: {
      type: String,
      default: "Built for PDA College & campus academic collaboration.",
    },
    aboutDescription: {
      type: String,
      default: "Synapse 2.0 unifies student learning resources, previous year question papers, faculty directories, academic results, and collaborative moderation in one connected platform.",
    },
    allowStudentRegistration: { type: Boolean, default: true },
    allowFacultyRegistration: { type: Boolean, default: false },
    autoApproveFacultyUploads: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

const SiteConfig = mongoose.model("SiteConfig", siteConfigSchema);
export default SiteConfig;
