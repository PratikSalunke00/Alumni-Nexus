import mongoose from "mongoose";

const connectDB = async () => {
  const mongoUri =
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/alumni-nexus";
  const conn = await mongoose.connect(mongoUri);
  console.log("connected to mongodb");
  return conn;
};

export default connectDB;