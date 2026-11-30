import { Router } from "express";
import {
  listVolunteers, getVolunteer, getVolunteerFull,
  createVolunteer, updateVolunteer, deleteVolunteer,
} from "../db.js";

export const volunteersRouter = Router();

volunteersRouter.get("/", (req, res) => {
  let list = listVolunteers();
  const { status, q } = req.query;
  if (status && status !== "all") list = list.filter((v) => v.status === status);
  if (q) {
    const t = String(q).toLowerCase();
    list = list.filter((v) =>
      v.name.toLowerCase().includes(t) ||
      v.email.toLowerCase().includes(t) ||
      (v.phone || "").toLowerCase().includes(t) ||
      (v.city || "").toLowerCase().includes(t) ||
      v.skills.join(" ").toLowerCase().includes(t)
    );
  }
  list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(list);
});

volunteersRouter.post("/", (req, res) => {
  const { name, email } = req.body || {};
  if (!String(name || "").trim() || !String(email || "").trim()) {
    return res.status(400).json({ error: "Name and email are required" });
  }
  const exists = listVolunteers().some((v) => v.email === String(email).toLowerCase());
  if (exists) return res.status(409).json({ error: "A volunteer with this email already exists" });
  const v = createVolunteer(req.body);
  res.status(201).json(v);
});

volunteersRouter.get("/:id", (req, res) => {
  const v = getVolunteerFull(req.params.id);
  if (!v) return res.status(404).json({ error: "Volunteer not found" });
  res.json(v);
});

volunteersRouter.patch("/:id", (req, res) => {
  const existing = getVolunteer(req.params.id);
  if (!existing) return res.status(404).json({ error: "Volunteer not found" });
  if (req.body.email && String(req.body.email).toLowerCase() !== existing.email) {
    const dup = listVolunteers().some((v) => v.email === String(req.body.email).toLowerCase());
    if (dup) return res.status(409).json({ error: "Email already in use" });
  }
  const v = updateVolunteer(req.params.id, req.body);
  res.json(v);
});

volunteersRouter.delete("/:id", (req, res) => {
  deleteVolunteer(req.params.id);
  res.json({ ok: true });
});
