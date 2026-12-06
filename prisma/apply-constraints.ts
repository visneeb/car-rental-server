// Adds the booking constraints to an existing database without touching its data.
// Run: npm run db:constraints
import { db } from "../src/config/database";
import { addBookingConstraints } from "./constraints";

db.transaction(addBookingConstraints)
  .then(() => console.log("Booking constraints are in place"))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
