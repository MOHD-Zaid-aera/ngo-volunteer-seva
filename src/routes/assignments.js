import { Router } from "express";
import { listAssignments, createAssignment, updateAssignment, deleteAssignment } from "../db.js";

export const assignmentsRouter = Router();

assignmentsRouter.get("/", (req, res) => {
  res.json(listAssignments(req.query));
});

assignmentsRouter.post("/", (req, res) => {
  const { volunteerId, taskId } = req.body || {};
  if (!volunteerId || !taskId) return res.status(400).json({ error: "volunteerId and taskId are required" });
  const result = createAssignment(req.body);
  if (!result) return res.status(404).json({ error: "Volunteer or task not found" });
  if (result.error === "already_assigned") return res.status(409).json({ error: "Volunteer is already assigned to this task" });
  res.status(201).json(result);
});

assignmentsRouter.patch("/:id", (req, res) => {
  const a = updateAssignment(req.params.id, req.body);
  if (!a) return res.status(404).json({ error: "Assignment not found" });
  res.json(a);
});

assignmentsRouter.delete("/:id", (req, res) => {
  deleteAssignment(req.params.id);
  res.json({ ok: true });
});
