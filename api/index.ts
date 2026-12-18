import { createApp } from "../server/createApp.js";

/** Hobby plan caps at 10s; keep init + queries within this window. */
export const config = {
  maxDuration: 10,
};

export default await createApp();