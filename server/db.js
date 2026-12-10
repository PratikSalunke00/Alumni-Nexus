import mongoose from "mongoose";

const connectDB = async () => {
  const mongoUri =
    process.env.MONGODB_URI ||
    (process.env.NODE_ENV !== "production"
      ? "mongodb://127.0.0.1:27017/alumni-nexus"
      : "");

  if (!mongoUri) {
    throw new Error("MONGODB_URI must be configured in production.");
  }

  const conn = await mongoose.connect(mongoUri);
  console.log("connected to mongodb");
  return conn;
};

export default connectDB;