import "dotenv/config";
import app from "./index.js";
import { connectDB } from "./lib/db.js";

const PORT = process.env.PORT || 3000;
try {
  await connectDB();
  app.listen(PORT, () => console.log(`Synapse is running at http://localhost:${PORT}`));
} catch (error) {
  console.error("Unable to start Synapse:", error);
  process.exit(1);
}
