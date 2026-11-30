import { Router } from "express";
import { listParticipation, upsertParticipation } from "../db.js";

export const participationRouter = Router();

participationRouter.get("/", (req, res) => {
  res.json(listParticipation(req.query));
});

participationRouter.post("/", (req, res) => {
  const { volunteerId, taskId } = req.body || {};
  if (!volunteerId || !taskId) return res.status(400).json({ error: "volunteerId and taskId are required" });
  const p = upsertParticipation(req.body);
  if (!p) return res.status(404).json({ error: "Volunteer or task not found" });
  res.status(201).json(p);
});

export default participationRouter;
