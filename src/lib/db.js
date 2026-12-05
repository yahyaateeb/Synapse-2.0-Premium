
import mongoose from "mongoose";

let connectionPromise;

export async function connectDB() {
  const uri = process.env.DB_URI;

  if (!uri) {
    throw new Error(
      "DB_URI is missing. Please configure MongoDB in environment variables."
    );
  }

  // Already connected
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Connection is currently being established
  if (mongoose.connection.readyState === 2 && connectionPromise) {
    return connectionPromise;
  }

  // Establish a fresh connection
  connectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 0,
    })
    .then(() => {
      console.log(
        `MongoDB connected: ${mongoose.connection.host}`
      );

      return mongoose.connection;
    })
    .catch((error) => {
      connectionPromise = undefined;

      console.error("MongoDB connection failed:", error.message);

      throw error;
    });

  return connectionPromise;
}

// Clear cached promise when MongoDB disconnects
mongoose.connection.on("disconnected", () => {
  connectionPromise = undefined;
  console.warn("MongoDB disconnected. A new connection will be established.");
});

mongoose.connection.on("error", (error) => {
  console.error("MongoDB connection error:", error.message);
});
