import mongoose from 'mongoose';

const globalForDb = globalThis as unknown as {
  mongooseConn?: Promise<typeof mongoose>;
};

export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in environment variables');
  }
  if (!globalForDb.mongooseConn) {
    globalForDb.mongooseConn = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
      })
      .catch((err) => {
        globalForDb.mongooseConn = undefined;
        throw err;
      });
  }
  return globalForDb.mongooseConn;
}
