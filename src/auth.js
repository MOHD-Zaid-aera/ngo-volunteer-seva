import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "crypto";
import { promisify } from "util";
import { Router } from "express";
import { findVolunteerAccount, getVolunteerFull, joinTask, registerVolunteerAccount } from "./db.js";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "seva_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const DUMMY_SALT = "seva-connect-login-check";
const DUMMY_HASH = await scrypt("invalid-password", DUMMY_SALT, 64, { maxmem: 64 * 1024 * 1024 });

export function adminCredentialsConfigured() {
  return Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);
}

function safeEqual(left, right) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = await scrypt(password, salt, 64, { maxmem: 64 * 1024 * 1024 });
  return { salt, hash: hash.toString("hex") };
}

async function verifyPassword(password, salt, expectedHash) {
  const actual = await scrypt(password, salt, 64, { maxmem: 64 * 1024 * 1024 });
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

function cookieValue(req) {
  const cookies = (req.headers.cookie || "").split(";").map((part) => part.trim());
  const cookie = cookies.find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie ? cookie.slice(SESSION_COOKIE.length + 1) : "";
}

function getSession(req) {
  const id = cookieValue(req);
  const session = sessions.get(id);
  if (!session || session.expiresAt <= Date.now()) {
    if (id) sessions.delete(id);
    return null;
  }
  return session;
}

function setSessionCookie(res, id, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.set("Set-Cookie", `${SESSION_COOKIE}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
}

function cleanExpiredSessions(now) {
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id);
  }
}

function tooManyAttempts(req, res) {
  const now = Date.now();
  const previous = loginAttempts.get(req.ip);
  const attempt = previous && previous.resetAt > now
    ? previous
    : { count: 0, resetAt: now + ATTEMPT_WINDOW_MS };
  if (attempt.count >= MAX_ATTEMPTS) {
    res.set("Retry-After", String(Math.ceil((attempt.resetAt - now) / 1000)));
    res.status(429).json({ error: "Too many attempts. Please try again later." });
    return true;
  }
  attempt.count += 1;
  loginAttempts.set(req.ip, attempt);
  return false;
}

function startSession(res, role, user = {}) {
  cleanExpiredSessions(Date.now());
  const id = randomBytes(32).toString("base64url");
  sessions.set(id, { role, ...user, expiresAt: Date.now() + SESSION_TTL_MS });
  setSessionCookie(res, id, SESSION_TTL_MS / 1000);
}

export function requireAdmin(req, res, next) {
  const session = getSession(req);
  if (!session || session.role !== "admin") {
    res.set("Cache-Control", "no-store");
    return res.status(401).json({ error: "Admin login required" });
  }
  res.set("Cache-Control", "no-store");
  next();
}

function requireVolunteer(req, res, next) {
  const session = getSession(req);
  if (!session || session.role !== "volunteer" || !session.volunteerId) {
    res.set("Cache-Control", "no-store");
    return res.status(401).json({ error: "Volunteer sign-in required" });
  }
  req.volunteerId = session.volunteerId;
  res.set("Cache-Control", "no-store");
  next();
}

export const authRouter = Router();

authRouter.get("/session", (req, res) => {
  const session = getSession(req);
  res.set("Cache-Control", "no-store");
  res.json({
    configured: adminCredentialsConfigured(),
    authenticated: Boolean(session),
    role: session?.role || "public",
    name: session?.name || "",
  });
});

authRouter.get("/me", requireVolunteer, (req, res) => {
  const volunteer = getVolunteerFull(req.volunteerId);
  if (!volunteer) return res.status(404).json({ error: "Volunteer profile not found" });
  res.json(volunteer);
});

authRouter.post("/me/assignments", requireVolunteer, (req, res) => {
  const { taskId } = req.body || {};
  if (typeof taskId !== "string" || !taskId.trim()) {
    return res.status(400).json({ error: "taskId is required" });
  }
  const result = joinTask(req.volunteerId, taskId);
  if (result.error === "not_found") return res.status(404).json({ error: "Volunteer or opportunity not found" });
  if (result.error === "already_joined") return res.status(409).json({ error: "You have already joined this opportunity" });
  if (result.error === "opportunity_unavailable") {
    return res.status(409).json({ error: "This opportunity is full or no longer accepting volunteers. Please choose one with available places or ask an administrator to increase its capacity." });
  }
  res.status(201).json(result.assignment);
});

authRouter.post("/login", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!req.is("application/json")) return res.status(415).json({ error: "JSON request body required" });
  if (tooManyAttempts(req, res)) return;

  const { identifier, password } = req.body || {};
  const validInput = typeof identifier === "string" && identifier.length > 0 && identifier.length <= 254
    && typeof password === "string" && password.length > 0 && password.length <= 256;
  if (!validInput) {
    await verifyPassword("invalid-password", DUMMY_SALT, DUMMY_HASH.toString("hex"));
    return res.status(401).json({ error: "Invalid username/email or password" });
  }

  const adminUser = process.env.ADMIN_USERNAME || "";
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const isAdmin = adminCredentialsConfigured()
    && safeEqual(identifier, adminUser)
    && safeEqual(password, adminPassword);
  if (isAdmin) {
    loginAttempts.delete(req.ip);
    startSession(res, "admin");
    return res.json({ authenticated: true, role: "admin" });
  }

  const account = findVolunteerAccount(identifier);
  const isVolunteer = account
    ? await verifyPassword(password, account.passwordSalt, account.passwordHash)
    : await verifyPassword(password, DUMMY_SALT, DUMMY_HASH.toString("hex"));
  if (!isVolunteer) return res.status(401).json({ error: "Invalid username/email or password" });

  loginAttempts.delete(req.ip);
  const volunteer = account && { id: account.volunteerId, name: account.name || account.email };
  startSession(res, "volunteer", { volunteerId: volunteer.id, name: volunteer.name });
  res.json({ authenticated: true, role: "volunteer", name: volunteer.name });
});

authRouter.post("/register", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!req.is("application/json")) return res.status(415).json({ error: "JSON request body required" });
  if (tooManyAttempts(req, res)) return;

  const { name, email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
    return res.status(400).json({ error: "Enter your name (up to 120 characters)." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 10 || password.length > 256) {
    return res.status(400).json({ error: "Choose a password with at least 10 characters." });
  }
  if (req.body.consent !== true) {
    return res.status(400).json({ error: "Please confirm that we may use your details to contact you about volunteering." });
  }
  if (req.body.taskId !== undefined && (typeof req.body.taskId !== "string" || !req.body.taskId.trim())) {
    return res.status(400).json({ error: "A valid taskId is required to join an opportunity." });
  }
  if (typeof req.body.phone === "string" && req.body.phone.length > 40) {
    return res.status(400).json({ error: "Phone number must be 40 characters or fewer." });
  }
  if (typeof req.body.city === "string" && req.body.city.length > 100) {
    return res.status(400).json({ error: "City must be 100 characters or fewer." });
  }

  const credentials = await hashPassword(password);
  const result = registerVolunteerAccount({
    name: name.trim(),
    email: normalizedEmail,
    phone: typeof req.body.phone === "string" ? req.body.phone.trim() : "",
    city: typeof req.body.city === "string" ? req.body.city.trim() : "",
  }, { salt: credentials.salt, hash: credentials.hash }, typeof req.body.taskId === "string" ? req.body.taskId : "");
  if (!result) return res.status(409).json({ error: "This email is already registered. Try signing in instead." });
  if (result.error === "opportunity_unavailable") {
    return res.status(409).json({ error: "This opportunity is full or no longer accepting volunteers. Please choose one with available places or ask an administrator to increase its capacity. Your account was not created." });
  }

  loginAttempts.delete(req.ip);
  startSession(res, "volunteer", { volunteerId: result.volunteer.id, name: result.volunteer.name });
  res.status(201).json({
    authenticated: true,
    role: "volunteer",
    name: result.volunteer.name,
    joinedOpportunity: Boolean(result.assignment),
  });
});

authRouter.post("/logout", (req, res) => {
  const id = cookieValue(req);
  if (id) sessions.delete(id);
  setSessionCookie(res, "", 0);
  res.set("Cache-Control", "no-store");
  res.json({ authenticated: false });
});
