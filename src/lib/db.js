
import mongoose from "mongoose";

let connectionPromise;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!process.env.DB_URI) {
    throw new Error(
      "DB_URI is missing. Configure your MongoDB connection string."
    );
  }

  // Reuse an active connection attempt.
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(process.env.DB_URI, {
      serverSelectionTimeoutMS:
        Number(process.env.DB_SERVER_SELECTION_TIMEOUT_MS) || 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: Number(process.env.DB_MAX_POOL_SIZE) || 10,
      minPoolSize: 0,
    })
    .then((connection) => {
      console.log(
        `Connected to MongoDB: ${connection.connection.host}`
      );
      return connection;
    })
    .catch((error) => {
      connectionPromise = undefined;
      console.error("MongoDB connection failed:", error.message);
      throw error;
    });

  return connectionPromise;
}
