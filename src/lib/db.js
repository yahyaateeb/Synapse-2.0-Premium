import mongoose from "mongoose";

let connectionPromise;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!process.env.DB_URI) {
    throw new Error("DB_URI is missing. Add your MongoDB connection string to the environment variables.");
  }
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.DB_URI, {
      serverSelectionTimeoutMS: Number(process.env.DB_SERVER_SELECTION_TIMEOUT_MS) || 7000,
      connectTimeoutMS: 7000,
      socketTimeoutMS: 20000,
      maxPoolSize: Number(process.env.DB_MAX_POOL_SIZE) || 10,
      minPoolSize: 0,
      heartbeatFrequencyMS: 10000,
      bufferCommands: false,
    }).then((connection) => {
      console.log(`Connected to MongoDB: ${connection.connection.host}`);
      return connection;
    }).catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }
  return connectionPromise;
}
