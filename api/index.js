import app from "../src/index.js";
import { connectDB } from "../src/lib/db.js";

export default async function handler(req, res) {
  try {
    await connectDB();
    return app(req, res);
  } catch (error) {
    console.error("Synapse request failed:", error);
    return res.status(503).send("Synapse is temporarily unavailable. Check the database configuration.");
  }
}
