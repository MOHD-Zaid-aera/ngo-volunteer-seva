import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "crypto";
import { promisify } from "util";
import { Router } from "express";
import { findVolunteerAccount, getVolunteerFull, joinTask, registerVolunteerAccount } from "./db.js";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "seva_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 15;
const MAX_REGISTER_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const DUMMY_SALT = "seva-connect-login-check";
const DUMMY_HASH = await scrypt("invalid-password", DUMMY_SALT, 64, { maxmem: 64 * 1024 * 1024 });

export function adminCredentialsConfigured() {
  return Boolean((process.env.ADMIN_USERNAME || "").trim() && (process.env.ADMIN_PASSWORD || ""));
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

function setSessionCookie(req, res, id, maxAge) {
  const isHttps = req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  const secure = isHttps ? "; Secure" : "";
  res.set("Set-Cookie", `${SESSION_COOKIE}=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`);
}

function cleanExpiredSessions(now) {
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id);
  }
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function isRateLimited(req, res, bucket, maxAttempts) {
  const now = Date.now();
  const key = `${bucket}:${clientIp(req)}`;
  const previous = loginAttempts.get(key);
  if (previous && previous.resetAt > now && previous.count >= maxAttempts) {
    res.set("Retry-After", String(Math.ceil((previous.resetAt - now) / 1000)));
    res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    return true;
  }
  return false;
}

function recordAttempt(req, bucket) {
  const now = Date.now();
  const key = `${bucket}:${clientIp(req)}`;
  const previous = loginAttempts.get(key);
  const attempt = previous && previous.resetAt > now
    ? previous
    : { count: 0, resetAt: now + ATTEMPT_WINDOW_MS };
  attempt.count += 1;
  loginAttempts.set(key, attempt);
}

function clearAttempts(req, bucket) {
  loginAttempts.delete(`${bucket}:${clientIp(req)}`);
}

function startSession(req, res, role, user = {}) {
  cleanExpiredSessions(Date.now());
  const id = randomBytes(32).toString("base64url");
  sessions.set(id, { role, ...user, expiresAt: Date.now() + SESSION_TTL_MS });
  setSessionCookie(req, res, id, SESSION_TTL_MS / 1000);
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
  if (isRateLimited(req, res, "login", MAX_LOGIN_ATTEMPTS)) return;

  const { identifier, password, mode } = req.body || {};
  const trimmedIdentifier = typeof identifier === "string" ? identifier.trim() : "";
  const validInput = trimmedIdentifier.length > 0 && trimmedIdentifier.length <= 254
    && typeof password === "string" && password.length > 0 && password.length <= 256;
  if (!validInput) {
    await verifyPassword("invalid-password", DUMMY_SALT, DUMMY_HASH.toString("hex"));
    return res.status(400).json({ error: "Enter both your email/username and password." });
  }

  const adminUser = (process.env.ADMIN_USERNAME || "").trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  if (mode === "admin" && !adminCredentialsConfigured()) {
    return res.status(503).json({
      error: "Admin login is not configured on this server. Set ADMIN_USERNAME and ADMIN_PASSWORD in your environment variables.",
    });
  }

  const isAdmin = adminCredentialsConfigured()
    && safeEqual(trimmedIdentifier, adminUser)
    && safeEqual(password, adminPassword);
  if (isAdmin) {
    clearAttempts(req, "login");
    startSession(req, res, "admin");
    return res.json({ authenticated: true, role: "admin" });
  }

  const account = findVolunteerAccount(trimmedIdentifier);
  const isVolunteer = account
    ? await verifyPassword(password, account.passwordSalt, account.passwordHash)
    : await verifyPassword(password, DUMMY_SALT, DUMMY_HASH.toString("hex"));
  if (!isVolunteer) {
    recordAttempt(req, "login");
    return res.status(401).json({ error: "Invalid email/username or password." });
  }

  const volunteerRecord = getVolunteerFull(account.volunteerId);
  if (!volunteerRecord) {
    recordAttempt(req, "login");
    return res.status(401).json({ error: "Volunteer profile no longer exists. Please register again." });
  }

  clearAttempts(req, "login");
  const displayName = volunteerRecord.name || account.name || account.email;
  startSession(req, res, "volunteer", { volunteerId: account.volunteerId, name: displayName });
  res.json({ authenticated: true, role: "volunteer", name: displayName });
});

authRouter.post("/register", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!req.is("application/json")) return res.status(415).json({ error: "JSON request body required" });
  if (isRateLimited(req, res, "register", MAX_REGISTER_ATTEMPTS)) return;

  const { name, email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
    return res.status(400).json({ error: "Enter your name (up to 120 characters)." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 256) {
    return res.status(400).json({ error: "Choose a password with at least 8 characters." });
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
  if (!result) {
    recordAttempt(req, "register");
    return res.status(409).json({ error: "This email is already registered. Try signing in instead." });
  }
  if (result.error === "opportunity_unavailable") {
    return res.status(409).json({ error: "This opportunity is full or no longer accepting volunteers. Please choose one with available places or ask an administrator to increase its capacity. Your account was not created." });
  }

  clearAttempts(req, "register");
  startSession(req, res, "volunteer", { volunteerId: result.volunteer.id, name: result.volunteer.name });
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
  setSessionCookie(req, res, "", 0);
  res.set("Cache-Control", "no-store");
  res.json({ authenticated: false });
});
