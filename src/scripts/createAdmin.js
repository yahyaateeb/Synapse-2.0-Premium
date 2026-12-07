import "dotenv/config";
import readline from "readline";
import mongoose from "mongoose";
import { connectDB } from "../lib/db.js";
import User from "../models/user.model.js";
import { logActivity } from "../utils/portalHelpers.js";

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

function askHidden(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);
    let value = "";
    if (!stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question("", (ans) => {
        rl.close();
        resolve(ans.trim());
      });
      return;
    }
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (ch) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        stdout.write("\nCancelled.\n");
        process.exit(1);
      } else if (ch === "\u007f" || ch === "\b") {
        if (value.length > 0) {
          value = value.slice(0, -1);
          stdout.write("\b \b");
        }
      } else {
        value += ch;
        stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function run() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("\n=== SYNAPSE 2.0 — Secure Administrator Bootstrap ===\n");
    await connectDB();

    const name = await ask(rl, "Admin Full Name: ");
    const email = (await ask(rl, "Admin Email: ")).toLowerCase();
    const department = (await ask(rl, "Department (default: Administration): ")) || "Administration";
    rl.close();

    if (!name || !email || !email.includes("@")) {
      console.error("Error: Valid name and email are required.");
      process.exit(1);
    }

    const existing = await User.findOne({ email });
    if (existing) {
      console.error(`Error: An account with email "${email}" already exists (role: ${existing.role}).`);
      process.exit(1);
    }

    const password = await askHidden("Admin Password (min 8 chars): ");
    const confirm = await askHidden("Confirm Password: ");

    if (password.length < 8) {
      console.error("Error: Password must be at least 8 characters long.");
      process.exit(1);
    }
    if (password !== confirm) {
      console.error("Error: Passwords do not match.");
      process.exit(1);
    }

    const admin = new User({
      name,
      email,
      role: "admin",
      department,
      isActive: true,
      isEmailVerified: true,
    });
    await admin.setPassword(password);
    await admin.save();

    await logActivity({
      user: admin,
      action: "ADMIN_BOOTSTRAPPED",
      targetType: "User",
      targetId: admin._id,
      details: `Initial administrator account created for ${email}`,
    });

    console.log(`\nSuccess! Administrator "${admin.name}" (${admin.email}) created.`);
    console.log("You can now sign in at /login using this email and password.\n");
  } catch (err) {
    console.error("Failed to create administrator:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

run();
