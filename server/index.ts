import "dotenv/config";
import { createApp } from "./createApp.js";

const PORT = Number(process.env.PORT) || 3001;

const app = await createApp();
app.listen(PORT, () => {
  console.log(`CH CRM API listening on http://localhost:${PORT}`);
});