// Vercel serverless entry: the whole Express API runs as one function (see vercel.json rewrites).
import app from '../backend/src/app.js';
import { connectDB } from '../backend/src/config/db.js';
import { seedDatabaseIfNeeded, seedExtrasIfNeeded, seedDemoCustomerIfNeeded } from '../backend/src/seed.js';

let ready = null;
const init = () => {
  if (!ready) {
    ready = (async () => {
      await connectDB();
      await seedDatabaseIfNeeded();
      await seedExtrasIfNeeded();
      await seedDemoCustomerIfNeeded();
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
};

export default async function handler(req, res) {
  try {
    await init();
  } catch (e) {
    return res.status(503).json({ success: false, message: 'Database unavailable. Check MONGODB_URI.' });
  }
  return app(req, res);
}
