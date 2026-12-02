// JSON file-based storage layer for SevaConnect.
// Provides CRUD helpers over four collections: volunteers, tasks, assignments, participation.
// On first run (or if the file is empty), seeds realistic sample data.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const DB_FILE = process.env.SEVA_DB_FILE || join(DATA_DIR, "db.json");

/** @typedef {{volunteers:any[],tasks:any[],assignments:any[],participation:any[]}} DB */

function emptyDb() {
  return { volunteers: [], tasks: [], assignments: [], participation: [], accounts: [] };
}

function load() {
  if (!existsSync(DB_FILE)) {
    mkdirSync(dirname(DB_FILE), { recursive: true });
    const seeded = seed();
    save(seeded);
    return seeded;
  }
  try {
    const raw = readFileSync(DB_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.volunteers) return seedAndSave();
    if (!Array.isArray(data.accounts)) data.accounts = [];
    return data;
  } catch {
    return seedAndSave();
  }
}

function seedAndSave() {
  const s = seed();
  save(s);
  return s;
}

function save(db) {
  mkdirSync(dirname(DB_FILE), { recursive: true });
  writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Singleton in-memory cache, persisted to disk on every mutation.
let cache = null;
function db() {
  if (!cache) cache = load();
  return cache;
}
function persist() {
  save(db());
}

/* ---------------- Helpers ---------------- */
export function listVolunteers() {
  return db().volunteers.map(toVolunteerDto);
}
export function getVolunteer(id) {
  const v = db().volunteers.find((x) => x.id === id);
  return v ? toVolunteerDto(v) : null;
}
export function getVolunteerFull(id) {
  const v = db().volunteers.find((x) => x.id === id);
  if (!v) return null;
  const dto = toVolunteerDto(v);
  dto.assignments = db().assignments
    .filter((a) => a.volunteerId === id)
    .map((a) => ({ ...a, task: db().tasks.find((t) => t.id === a.taskId) }))
    .sort((a, b) => new Date(b.assignedAt) - new Date(a.assignedAt));
  dto.participation = db().participation
    .filter((p) => p.volunteerId === id)
    .map((p) => ({ ...p, task: db().tasks.find((t) => t.id === p.taskId) }))
    .sort((a, b) => new Date(b.loggedAt) - new Date(a.loggedAt));
  return dto;
}
export function createVolunteer(body) {
  const v = {
    id: randomUUID(),
    name: String(body.name || "").trim(),
    email: String(body.email || "").trim().toLowerCase(),
    phone: String(body.phone || ""),
    age: body.age ? Number(body.age) : null,
    gender: body.gender || null,
    city: body.city || null,
    address: body.address || null,
    skills: arr(body.skills),
    interests: arr(body.interests),
    availability: arr(body.availability),
    motivation: body.motivation || null,
    emergencyName: body.emergencyName || null,
    emergencyPhone: body.emergencyPhone || null,
    status: body.status || "pending",
    totalHours: 0,
    tasksCompleted: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db().volunteers.push(v);
  persist();
  return toVolunteerDto(v);
}
export function findVolunteerAccount(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return db().accounts.find((account) => account.email === normalizedEmail) || null;
}
export function registerVolunteerAccount(body, credentials, taskId = "") {
  const d = db();
  const email = String(body.email || "").trim().toLowerCase();
  if (d.accounts.some((account) => account.email === email)) return null;
  const task = taskId ? d.tasks.find((item) => item.id === taskId) : null;
  if (taskId && (!task || !canJoinTask(task, d.assignments))) {
    return { error: "opportunity_unavailable" };
  }
  let volunteer = d.volunteers.find((item) => item.email === email);
  if (volunteer) {
    if (body.name && !volunteer.name) volunteer.name = String(body.name).trim();
    if (body.phone && !volunteer.phone) volunteer.phone = String(body.phone).trim();
    if (body.city && !volunteer.city) volunteer.city = String(body.city).trim();
    volunteer.updatedAt = new Date().toISOString();
  } else {
    volunteer = {
      id: randomUUID(),
      name: String(body.name || "").trim(),
      email,
      phone: String(body.phone || "").trim(),
      age: null,
      gender: null,
      city: String(body.city || "").trim() || null,
      address: null,
      skills: [],
      interests: [],
      availability: [],
      motivation: null,
      emergencyName: null,
      emergencyPhone: null,
      status: "pending",
      totalHours: 0,
      tasksCompleted: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    d.volunteers.push(volunteer);
  }
  d.accounts.push({
    id: randomUUID(),
    volunteerId: volunteer.id,
    name: volunteer.name,
    email,
    passwordSalt: credentials.salt,
    passwordHash: credentials.hash,
    createdAt: new Date().toISOString(),
  });
  let assignment = null;
  if (task && !d.assignments.some((item) => item.volunteerId === volunteer.id && item.taskId === task.id)) {
    assignment = createTaskAssignment(volunteer.id, task);
  }
  persist();
  return {
    volunteer: { id: volunteer.id, name: volunteer.name, email: volunteer.email },
    assignment,
  };
}
export function joinTask(volunteerId, taskId) {
  const d = db();
  const volunteer = d.volunteers.find((item) => item.id === volunteerId);
  const task = d.tasks.find((item) => item.id === taskId);
  if (!volunteer || !task) return { error: "not_found" };
  if (d.assignments.some((item) => item.volunteerId === volunteerId && item.taskId === taskId)) {
    return { error: "already_joined" };
  }
  if (!canJoinTask(task, d.assignments)) return { error: "opportunity_unavailable" };
  const assignment = createTaskAssignment(volunteerId, task);
  persist();
  return { assignment };
}
function canJoinTask(task, assignments) {
  const assignedCount = assignments.filter((assignment) => assignment.taskId === task.id).length;
  return ["open", "ongoing"].includes(taskStatus(task, assignedCount))
    && assignedCount < task.requiredVolunteers;
}
function taskStatus(task, assignedCount) {
  return task.status === "open" && assignedCount >= task.requiredVolunteers
    ? "full"
    : task.status;
}
function createTaskAssignment(volunteerId, task) {
  const assignment = {
    id: randomUUID(),
    volunteerId,
    taskId: task.id,
    status: "assigned",
    note: null,
    assignedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db().assignments.push(assignment);
  const count = db().assignments.filter((item) => item.taskId === task.id).length;
  if (count >= task.requiredVolunteers && task.status === "open") task.status = "full";
  return { ...assignment, volunteer: toVolunteerDto(db().volunteers.find((item) => item.id === volunteerId)) };
}
export function updateVolunteer(id, body) {
  const v = db().volunteers.find((x) => x.id === id);
  if (!v) return null;
  for (const k of ["name", "phone", "gender", "city", "address", "motivation", "emergencyName", "emergencyPhone", "status"]) {
    if (body[k] !== undefined) v[k] = body[k];
  }
  if (body.email !== undefined) v.email = String(body.email).toLowerCase();
  if (body.age !== undefined) v.age = body.age ? Number(body.age) : null;
  if (body.skills !== undefined) v.skills = arr(body.skills);
  if (body.interests !== undefined) v.interests = arr(body.interests);
  if (body.availability !== undefined) v.availability = arr(body.availability);
  v.updatedAt = new Date().toISOString();
  persist();
  return toVolunteerDto(v);
}
export function deleteVolunteer(id) {
  const d = db();
  d.volunteers = d.volunteers.filter((x) => x.id !== id);
  d.accounts = (d.accounts || []).filter((account) => account.volunteerId !== id);
  d.assignments = d.assignments.filter((a) => a.volunteerId !== id);
  d.participation = d.participation.filter((p) => p.volunteerId !== id);
  persist();
}
export function recomputeVolunteerAggregates(volunteerId) {
  const v = db().volunteers.find((x) => x.id === volunteerId);
  if (!v) return;
  const logs = db().participation.filter((p) => p.volunteerId === volunteerId && p.attended);
  v.totalHours = logs.reduce((s, p) => s + p.hoursServed, 0);
  v.tasksCompleted = logs.length;
  persist();
}

export function listTasks() {
  return db().tasks.map((t) => taskWithCounts(t));
}
export function getPublicReport() {
  const stats = getStats();
  return {
    activeVolunteers: stats.activeVolunteers,
    completedOpportunities: stats.completedTasks,
    totalHours: stats.totalHours,
    attendanceRate: stats.attendanceRate,
    opportunitiesByCategory: stats.tasksByCategory,
    hoursByMonth: stats.hoursByMonth,
  };
}
export function getTask(id) {
  const t = db().tasks.find((x) => x.id === id);
  if (!t) return null;
  const out = taskWithCounts(t);
  out.assignments = db().assignments
    .filter((a) => a.taskId === id)
    .map((a) => ({
      ...a,
      volunteer: toVolunteerDto(db().volunteers.find((v) => v.id === a.volunteerId)),
      participation: db().participation.find((p) => p.assignmentId === a.id) || null,
    }))
    .sort((a, b) => new Date(b.assignedAt) - new Date(a.assignedAt));
  out.participation = db().participation
    .filter((p) => p.taskId === id)
    .map((p) => ({ ...p, volunteer: toVolunteerDto(db().volunteers.find((v) => v.id === p.volunteerId)) }))
    .sort((a, b) => new Date(b.loggedAt) - new Date(a.loggedAt));
  return out;
}
export function createTask(body) {
  const t = {
    id: randomUUID(),
    title: String(body.title || "").trim(),
    description: body.description || null,
    category: body.category || "General",
    location: body.location || null,
    startDate: new Date(body.startDate).toISOString(),
    endDate: new Date(body.endDate).toISOString(),
    requiredVolunteers: body.requiredVolunteers ? Number(body.requiredVolunteers) : 1,
    requiredSkills: arr(body.requiredSkills),
    status: body.status || "open",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db().tasks.push(t);
  persist();
  return taskWithCounts(t);
}
export function updateTask(id, body) {
  const t = db().tasks.find((x) => x.id === id);
  if (!t) return null;
  for (const k of ["title", "description", "category", "location", "status"]) {
    if (body[k] !== undefined) t[k] = body[k];
  }
  if (body.startDate !== undefined) t.startDate = new Date(body.startDate).toISOString();
  if (body.endDate !== undefined) t.endDate = new Date(body.endDate).toISOString();
  if (body.requiredVolunteers !== undefined) t.requiredVolunteers = Number(body.requiredVolunteers);
  if (body.requiredSkills !== undefined) t.requiredSkills = arr(body.requiredSkills);
  t.updatedAt = new Date().toISOString();
  persist();
  return taskWithCounts(t);
}
export function deleteTask(id) {
  const d = db();
  d.tasks = d.tasks.filter((x) => x.id !== id);
  // Cascade: remove assignments & participation for this task
  const assignIds = d.assignments.filter((a) => a.taskId === id).map((a) => a.id);
  d.assignments = d.assignments.filter((a) => a.taskId !== id);
  d.participation = d.participation.filter((p) => p.taskId !== id && !assignIds.includes(p.assignmentId));
  persist();
}

export function listAssignments(filters = {}) {
  let list = db().assignments.slice();
  if (filters.taskId) list = list.filter((a) => a.taskId === filters.taskId);
  if (filters.volunteerId) list = list.filter((a) => a.volunteerId === filters.volunteerId);
  if (filters.status && filters.status !== "all") list = list.filter((a) => a.status === filters.status);
  return list
    .map((a) => ({ ...a, volunteer: toVolunteerDto(db().volunteers.find((v) => v.id === a.volunteerId)) }))
    .sort((a, b) => new Date(b.assignedAt) - new Date(a.assignedAt));
}
export function createAssignment(body) {
  const v = db().volunteers.find((x) => x.id === body.volunteerId);
  const t = db().tasks.find((x) => x.id === body.taskId);
  if (!v || !t) return null;
  const existing = db().assignments.find((a) => a.volunteerId === body.volunteerId && a.taskId === body.taskId);
  if (existing) return { error: "already_assigned" };
  const a = {
    id: randomUUID(),
    volunteerId: body.volunteerId,
    taskId: body.taskId,
    status: body.status || "assigned",
    note: body.note || null,
    assignedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db().assignments.push(a);
  // Auto-mark task full
  const count = db().assignments.filter((x) => x.taskId === body.taskId).length;
  if (count >= t.requiredVolunteers && t.status === "open") t.status = "full";
  persist();
  return { ...a, volunteer: toVolunteerDto(v) };
}
export function updateAssignment(id, body) {
  const a = db().assignments.find((x) => x.id === id);
  if (!a) return null;
  if (body.status !== undefined) a.status = body.status;
  if (body.note !== undefined) a.note = body.note;
  a.updatedAt = new Date().toISOString();
  persist();
  return { ...a, volunteer: toVolunteerDto(db().volunteers.find((v) => v.id === a.volunteerId)) };
}
export function deleteAssignment(id) {
  const d = db();
  const a = d.assignments.find((x) => x.id === id);
  d.assignments = d.assignments.filter((x) => x.id !== id);
  d.participation = d.participation.filter((p) => p.assignmentId !== id);
  // Reopen task if it was full
  if (a) {
    const t = d.tasks.find((x) => x.id === a.taskId);
    if (t && t.status === "full") {
      const cnt = d.assignments.filter((x) => x.taskId === t.id).length;
      if (cnt < t.requiredVolunteers) t.status = "open";
    }
  }
  persist();
}

export function listParticipation(filters = {}) {
  let list = db().participation.slice();
  if (filters.taskId) list = list.filter((p) => p.taskId === filters.taskId);
  if (filters.volunteerId) list = list.filter((p) => p.volunteerId === filters.volunteerId);
  return list
    .map((p) => ({ ...p, volunteer: toVolunteerDto(db().volunteers.find((v) => v.id === p.volunteerId)), task: db().tasks.find((t) => t.id === p.taskId) }))
    .sort((a, b) => new Date(b.loggedAt) - new Date(a.loggedAt));
}
export function upsertParticipation(body) {
  const d = db();
  const v = d.volunteers.find((x) => x.id === body.volunteerId);
  const t = d.tasks.find((x) => x.id === body.taskId);
  if (!v || !t) return null;
  // Find or create assignment
  let a = body.assignmentId
    ? d.assignments.find((x) => x.id === body.assignmentId)
    : d.assignments.find((x) => x.volunteerId === body.volunteerId && x.taskId === body.taskId);
  if (!a) {
    a = { id: randomUUID(), volunteerId: body.volunteerId, taskId: body.taskId, status: "completed", note: null, assignedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    d.assignments.push(a);
  }
  const attended = Boolean(body.attended);
  const hours = attended ? Number(body.hoursServed) || 0 : 0;
  let p = d.participation.find((x) => x.assignmentId === a.id);
  if (p) {
    p.attended = attended;
    p.hoursServed = hours;
    p.rating = body.rating !== undefined ? Number(body.rating) : null;
    p.feedback = body.feedback || null;
  } else {
    p = {
      id: randomUUID(),
      volunteerId: body.volunteerId,
      taskId: body.taskId,
      assignmentId: a.id,
      attended,
      hoursServed: hours,
      rating: body.rating !== undefined ? Number(body.rating) : null,
      feedback: body.feedback || null,
      loggedAt: t.endDate,
    };
    d.participation.push(p);
  }
  // Sync assignment status
  a.status = attended ? "completed" : "no_show";
  a.updatedAt = new Date().toISOString();
  persist();
  recomputeVolunteerAggregates(body.volunteerId);
  return { ...p, volunteer: toVolunteerDto(v) };
}

export function getStats() {
  const d = db();
  const totalVolunteers = d.volunteers.length;
  const activeVolunteers = d.volunteers.filter((v) => v.status === "active").length;
  const pendingVolunteers = d.volunteers.filter((v) => v.status === "pending").length;
  const totalTasks = d.tasks.length;
  const openTasks = d.tasks.filter((t) => t.status === "open" || t.status === "full").length;
  const upcomingTasks = d.tasks.filter((t) => new Date(t.startDate) > new Date() && t.status !== "completed").length;
  const completedTasks = d.tasks.filter((t) => t.status === "completed").length;
  const totalHours = d.participation.filter((p) => p.attended).reduce((s, p) => s + p.hoursServed, 0);
  const totalAssignments = d.assignments.length;
  const attended = d.participation.filter((p) => p.attended).length;
  const attendanceRate = d.participation.length ? Math.round((attended / d.participation.length) * 100) : 0;

  const volunteersByStatus = [
    { label: "Active", value: activeVolunteers },
    { label: "Pending", value: pendingVolunteers },
    { label: "Inactive", value: totalVolunteers - activeVolunteers - pendingVolunteers },
  ].filter((x) => x.value > 0);

  const catMap = new Map();
  for (const t of d.tasks) catMap.set(t.category, (catMap.get(t.category) || 0) + 1);
  const tasksByCategory = Array.from(catMap.entries()).map(([label, value]) => ({ label, value }));

  const now = new Date();
  const hoursByMonth = [];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = dt.toLocaleString("en-US", { month: "short" });
    const value = d.participation
      .filter((p) => {
        const pd = new Date(p.loggedAt);
        return pd.getMonth() === dt.getMonth() && pd.getFullYear() === dt.getFullYear() && p.attended;
      })
      .reduce((s, p) => s + p.hoursServed, 0);
    hoursByMonth.push({ label, value });
  }

  const topVolunteers = [...d.volunteers]
    .sort((a, b) => b.totalHours - a.totalHours)
    .slice(0, 5)
    .map((v) => ({ id: v.id, name: v.name, hours: v.totalHours, tasks: v.tasksCompleted }));

  const recentActivity = [];
  for (const v of d.volunteers.slice(0, 5)) {
    recentActivity.push({ id: "reg-" + v.id, type: "registration", message: `${v.name} registered as a volunteer`, at: v.createdAt });
  }
  for (const t of d.tasks.slice(0, 4)) {
    recentActivity.push({ id: "task-" + t.id, type: "task", message: `New opportunity posted: ${t.title}`, at: t.createdAt });
  }
  for (const a of d.assignments.slice(0, 5)) {
    const vol = d.volunteers.find((x) => x.id === a.volunteerId);
    const tk = d.tasks.find((x) => x.id === a.taskId);
    if (vol && tk) recentActivity.push({ id: "asg-" + a.id, type: "assignment", message: `${vol.name} was assigned to ${tk.title}`, at: a.assignedAt });
  }
  for (const p of d.participation.slice(0, 6)) {
    const tk = d.tasks.find((x) => x.id === p.taskId);
    if (tk) recentActivity.push({ id: "part-" + p.id, type: "participation", message: `${p.attended ? "Attended" : "Missed"} ${tk.title} (${p.hoursServed}h)`, at: p.loggedAt });
  }
  recentActivity.sort((a, b) => new Date(b.at) - new Date(a.at));

  return {
    totalVolunteers, activeVolunteers, pendingVolunteers,
    totalTasks, openTasks, upcomingTasks, completedTasks,
    totalHours, totalAssignments, attendanceRate,
    volunteersByStatus, tasksByCategory, hoursByMonth, topVolunteers,
    recentActivity: recentActivity.slice(0, 8),
  };
}

/* ---------------- Internal ---------------- */
function arr(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v.trim()) return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}
function toVolunteerDto(v) {
  return {
    ...v,
    skills: v.skills || [],
    interests: v.interests || [],
    availability: v.availability || [],
  };
}
function taskWithCounts(t) {
  const asg = db().assignments.filter((a) => a.taskId === t.id);
  const accepted = asg.filter((a) => a.status === "accepted" || a.status === "completed").length;
  const attended = asg.filter((a) => {
    const p = db().participation.find((x) => x.assignmentId === a.id);
    return p && p.attended;
  }).length;
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    category: t.category,
    location: t.location,
    startDate: t.startDate,
    endDate: t.endDate,
    requiredVolunteers: t.requiredVolunteers,
    requiredSkills: t.requiredSkills || [],
    status: taskStatus(t, asg.length),
    assignedCount: asg.length,
    acceptedCount: accepted,
    attendedCount: attended,
    createdAt: t.createdAt,
  };
}

/* ---------------- Seed ---------------- */
function daysFromNow(days, hour = 9, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
function seed() {
  const volunteerSeed = [
    { name: "Aarav Sharma", email: "aarav.sharma@example.com", phone: "+91 98200 11223", age: 28, gender: "male", city: "Pune", skills: ["Teaching", "IT Support"], interests: ["Education", "Community"], availability: ["Weekends", "Weekday Evenings"], motivation: "I want to give back to my community through education." },
    { name: "Priya Nair", email: "priya.nair@example.com", phone: "+91 98400 44556", age: 34, gender: "female", city: "Kochi", skills: ["Nursing", "First Aid"], interests: ["Health", "Relief"], availability: ["Weekdays", "Weekends"], motivation: "Healthcare access should be universal." },
    { name: "Rohan Mehta", email: "rohan.mehta@example.com", phone: "+91 99300 77889", age: 22, gender: "male", city: "Mumbai", skills: ["Photography", "IT Support"], interests: ["Environment", "Community"], availability: ["Weekends"], motivation: "Documenting impact drives more support." },
    { name: "Ananya Iyer", email: "ananya.iyer@example.com", phone: "+91 90040 22334", age: 41, gender: "female", city: "Chennai", skills: ["Counseling", "Teaching"], interests: ["Education", "Health"], availability: ["Weekday Mornings"], motivation: "Mental wellbeing matters as much as physical health." },
    { name: "Vikram Reddy", email: "vikram.reddy@example.com", phone: "+91 98660 55667", age: 30, gender: "male", city: "Hyderabad", skills: ["Driving", "Carpentry"], interests: ["Relief", "Community"], availability: ["Weekends", "Weekday Evenings"], motivation: "Ready to move supplies wherever needed." },
    { name: "Meera Joshi", email: "meera.joshi@example.com", phone: "+91 98230 88990", age: 26, gender: "female", city: "Pune", skills: ["Cooking", "Teaching"], interests: ["Community", "Education"], availability: ["Weekends"], motivation: "Food brings people together." },
    { name: "Kabir Singh", email: "kabir.singh@example.com", phone: "+91 99110 33445", age: 19, gender: "male", city: "Delhi", skills: ["Translation"], interests: ["Education", "Relief"], availability: ["Weekday Evenings", "Weekends"], motivation: "Bridging language gaps in relief work." },
    { name: "Sara Khan", email: "sara.khan@example.com", phone: "+91 98760 66778", age: 37, gender: "female", city: "Bengaluru", skills: ["Counseling", "First Aid"], interests: ["Health", "Community"], availability: ["Weekdays"], motivation: "Supporting survivors of crisis with empathy." },
    { name: "Dev Patel", email: "dev.patel@example.com", phone: "+91 99000 12345", age: 45, gender: "male", city: "Ahmedabad", skills: ["Carpentry", "Driving"], interests: ["Relief", "Community"], availability: ["Weekends"], motivation: "Rebuilding homes after disasters." },
    { name: "Ishita Bose", email: "ishita.bose@example.com", phone: "+91 98300 67890", age: 24, gender: "female", city: "Kolkata", skills: ["IT Support", "Photography"], interests: ["Environment", "Animal Welfare"], availability: ["Weekend Mornings"], motivation: "Tech for good, paws for all." },
    { name: "Arjun Das", email: "arjun.das@example.com", phone: "+91 99700 24680", age: 33, gender: "male", city: "Bhubaneswar", skills: ["Teaching", "Translation"], interests: ["Education"], availability: ["Weekday Evenings"], motivation: "Every child deserves a great teacher." },
    { name: "Neha Gupta", email: "neha.gupta@example.com", phone: "+91 98180 13579", age: 29, gender: "female", city: "Jaipur", skills: ["Nursing", "Counseling"], interests: ["Health", "Relief"], availability: ["Weekends"], motivation: "Compassion in action." },
  ];
  const taskSeed = [
    { title: "After-School Tutoring Drive", category: "Education", location: "Govt School, Yerwada", start: daysFromNow(2, 16), end: daysFromNow(2, 18), required: 6, skills: ["Teaching"], description: "Tutor 40 students in Maths and English for their upcoming exams." },
    { title: "Monsoon Tree Plantation", category: "Environment", location: "Hill Top, Vetal Tekdi", start: daysFromNow(4, 7), end: daysFromNow(4, 11), required: 12, skills: ["Driving", "Carpentry"], description: "Plant 300 native saplings and build protective guards." },
    { title: "Free Health Check-up Camp", category: "Health", location: "Community Hall, Hadapsar", start: daysFromNow(6, 9), end: daysFromNow(6, 14), required: 8, skills: ["Nursing", "First Aid"], description: "General health screening for 200 underprivileged residents." },
    { title: "Flood Relief Supply Sorting", category: "Relief", location: "Warehouse, Chinchwad", start: daysFromNow(1, 10), end: daysFromNow(1, 16), required: 10, skills: ["Driving"], description: "Sort and pack dry rations and blankets for flood-affected districts." },
    { title: "Beach Clean-up Initiative", category: "Environment", location: "Bandra Beach, Mumbai", start: daysFromNow(8, 6), end: daysFromNow(8, 10), required: 15, skills: [], description: "Clear plastic waste across 2km of coastline; document impact." },
    { title: "Senior Citizens Companion Visit", category: "Community", location: "Sunshine Old Age Home", start: daysFromNow(10, 10), end: daysFromNow(10, 12), required: 5, skills: ["Counseling"], description: "Spend quality time, listen and play games with elderly residents." },
    { title: "Stray Animal Vaccination Camp", category: "Animal Welfare", location: "SPCA Shelter, T Nagar", start: daysFromNow(12, 8), end: daysFromNow(12, 13), required: 6, skills: ["Nursing"], description: "Assist vets in vaccinating 120 stray dogs and cats." },
    { title: "Women's Literacy Workshop", category: "Education", location: "Lal Bagh Center", start: daysFromNow(14, 15), end: daysFromNow(14, 17), required: 4, skills: ["Teaching", "Translation"], description: "Conduct basic literacy sessions for 25 women." },
    { title: "Winter Clothes Distribution", category: "Relief", location: "Old Delhi Sector", start: daysFromNow(-6, 11), end: daysFromNow(-6, 15), required: 8, skills: ["Driving"], description: "Distribute warm clothes to 150 homeless individuals." },
    { title: "Mental Health Awareness Talk", category: "Health", location: "City Library, Bengaluru", start: daysFromNow(-3, 17), end: daysFromNow(-3, 19), required: 3, skills: ["Counseling"], description: "Host an awareness session on stress management for youth." },
  ];

  const volunteers = volunteerSeed.map((v, i) => ({
    id: randomUUID(),
    ...v,
    address: `${v.city}, India`,
    skills: v.skills,
    interests: v.interests,
    availability: v.availability,
    emergencyName: v.name.split(" ")[0] + " Family",
    emergencyPhone: v.phone,
    status: i < 9 ? "active" : i === 11 ? "inactive" : "pending",
    totalHours: 0,
    tasksCompleted: 0,
    createdAt: new Date(Date.now() - (volunteerSeed.length - i) * 86400000).toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  const tasks = taskSeed.map((t) => {
    const isPast = new Date(t.start).getTime() < Date.now();
    return {
      id: randomUUID(),
      title: t.title,
      description: t.description,
      category: t.category,
      location: t.location,
      startDate: t.start,
      endDate: t.end,
      requiredVolunteers: t.required,
      requiredSkills: t.skills,
      status: isPast ? "completed" : "open",
      createdAt: new Date(Date.now() - Math.random() * 7 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });

  const assignments = [];
  const participation = [];

  function pick(arr, n) {
    const c = arr.slice();
    const out = [];
    for (let i = 0; i < n && c.length; i++) out.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]);
    return out;
  }

  // Assign active volunteers to non-completed tasks
  for (const task of tasks) {
    if (task.status === "completed") continue;
    const eligible = volunteers.filter((v) => v.status === "active");
    const chosen = pick(eligible, Math.min(task.requiredVolunteers, eligible.length));
    for (const v of chosen) {
      assignments.push({
        id: randomUUID(),
        volunteerId: v.id,
        taskId: task.id,
        status: Math.random() > 0.3 ? "accepted" : "assigned",
        note: null,
        assignedAt: new Date(Date.now() - Math.random() * 5 * 86400000).toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }

  // Participation logs for completed tasks
  for (const task of tasks) {
    if (task.status !== "completed") continue;
    const eligible = volunteers.filter((v) => v.status === "active");
    const chosen = pick(eligible, Math.min(task.requiredVolunteers, eligible.length));
    for (const v of chosen) {
      const a = {
        id: randomUUID(),
        volunteerId: v.id,
        taskId: task.id,
        status: "completed",
        note: null,
        assignedAt: task.startDate,
        updatedAt: task.endDate,
      };
      assignments.push(a);
      const attended = Math.random() > 0.15;
      const hours = 2 + Math.floor(Math.random() * 4);
      participation.push({
        id: randomUUID(),
        volunteerId: v.id,
        taskId: task.id,
        assignmentId: a.id,
        attended,
        hoursServed: attended ? hours : 0,
        rating: attended ? 3 + Math.floor(Math.random() * 3) : null,
        feedback: attended ? "Great teamwork and smooth coordination." : null,
        loggedAt: task.endDate,
      });
      if (attended) {
        v.totalHours += hours;
        v.tasksCompleted += 1;
      }
    }
  }

  return { volunteers, tasks, assignments, participation, accounts: [] };
}
