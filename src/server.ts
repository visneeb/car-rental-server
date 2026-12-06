import { createApp } from "./app";
import { db } from "./config/database";
import { env } from "./config/env";
import { expirePendingBookings } from "./modules/bookings/booking.service";

const server = createApp().listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});

// shortcut: an in-process timer; move to a scheduled job when running several instances.
const sweep = () => void expirePendingBookings().catch(console.error);
sweep();
setInterval(sweep, 10 * 60 * 1000).unref();

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    void db.close().finally(() => process.exit(0));
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
