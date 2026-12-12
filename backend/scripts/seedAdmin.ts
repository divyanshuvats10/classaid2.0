// Creates an admin account. Public sign-up only allows students and teachers,
// so use this to create the first admin on a new database.
//
//   npm run seed:admin
//
// Override the defaults with ADMIN_REG, ADMIN_NAME and ADMIN_PASSWORD.
// The default password is for local development only: change it anywhere real.
import dotenv from "dotenv";
import mongoose from "mongoose";
import User from "../models/User";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/college-room";
const registration_number = process.env.ADMIN_REG || "admin";
const name = process.env.ADMIN_NAME || "Admin";
const password = process.env.ADMIN_PASSWORD || "admin123";

async function main() {
  await mongoose.connect(MONGODB_URI);

  const existing = await User.findOne({ registration_number });
  if (existing) {
    console.log(`User "${registration_number}" already exists (role: ${existing.role}); nothing changed.`);
  } else {
    // The User model hashes the password on save
    await new User({ registration_number, name, password, role: "admin" }).save();
    console.log(`Created admin "${registration_number}".`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Error seeding admin:", err);
  await mongoose.disconnect();
  process.exit(1);
});
