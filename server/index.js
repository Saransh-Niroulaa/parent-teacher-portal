try {
  process.loadEnvFile?.();
} catch {
  // .env is optional
}

import { createDb } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 4000);
const db = createDb();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`Atrium Parent-Teacher Portal API listening on http://localhost:${PORT}`);
});
