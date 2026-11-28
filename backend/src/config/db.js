import mongoose from 'mongoose';

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/restaurant_management_db';

  try {
    console.log('Connecting to MongoDB at:', uri);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log('MongoDB connected successfully to:', mongoose.connection.name);
  } catch (err) {
    console.error('Fatal: Could not connect to MongoDB:', err.message);
    process.exit(1);
  }
};
