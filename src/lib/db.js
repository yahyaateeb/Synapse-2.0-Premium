
import mongoose from "mongoose";

let connectionPromise;

export async function connectDB() {
  const uri = process.env.DB_URI;

  if (!uri) {
    throw new Error("DB_URI is missing from environment variables.");
  }

  // Reuse an active database connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Reuse an ongoing connection attempt
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 0,
    })
    .then(() => {
      console.log(
        "MongoDB connected:",
        mongoose.connection.host
      );

      return mongoose.connection;
    })
    .catch((error) => {
      connectionPromise = null;
      console.error("MongoDB connection failed:", error.message);
      throw error;
    });

  return connectionPromise;
}

// Allow a fresh connection after disconnection
mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
  console.warn("MongoDB disconnected. Reconnection required.");
});

mongoose.connection.on("error", (error) => {
  console.error("MongoDB error:", error.message);
});

