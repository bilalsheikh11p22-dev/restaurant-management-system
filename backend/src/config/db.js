import mongoose from 'mongoose';

let connecting = null;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/restaurant_management_db';
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    console.log('Connecting to MongoDB...');
    connecting = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).then(() => {
      console.log('MongoDB connected successfully to:', mongoose.connection.name);
      return mongoose.connection;
    }).catch((err) => {
      connecting = null; // allow a retry on the next request (serverless)
      console.error('Fatal: Could not connect to MongoDB:', err.message);
      if (!process.env.VERCEL) process.exit(1);
      throw err;
    });
  }
  return connecting;
};
