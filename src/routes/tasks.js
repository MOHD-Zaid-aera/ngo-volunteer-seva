import { Router } from "express";
import { listTasks, getTask, createTask, updateTask, deleteTask } from "../db.js";

export const tasksRouter = Router();

tasksRouter.get("/", (req, res) => {
  let list = listTasks();
  const { status, category, q } = req.query;
  if (status && status !== "all") list = list.filter((t) => t.status === status);
  if (category && category !== "all") list = list.filter((t) => t.category === category);
  if (q) {
    const t = String(q).toLowerCase();
    list = list.filter((x) =>
      x.title.toLowerCase().includes(t) ||
      (x.description || "").toLowerCase().includes(t) ||
      (x.location || "").toLowerCase().includes(t)
    );
  }
  list.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  res.json(list);
});

tasksRouter.post("/", (req, res) => {
  const { title, startDate, endDate } = req.body || {};
  if (!String(title || "").trim()) return res.status(400).json({ error: "Title is required" });
  if (!startDate || !endDate) return res.status(400).json({ error: "Start and end date are required" });
  if (isNaN(new Date(startDate)) || isNaN(new Date(endDate))) return res.status(400).json({ error: "Invalid dates" });
  const t = createTask(req.body);
  res.status(201).json(t);
});

tasksRouter.get("/:id", (req, res) => {
  const t = getTask(req.params.id);
  if (!t) return res.status(404).json({ error: "Task not found" });
  res.json(t);
});

tasksRouter.patch("/:id", (req, res) => {
  const t = updateTask(req.params.id, req.body);
  if (!t) return res.status(404).json({ error: "Task not found" });
  res.json(t);
});

tasksRouter.delete("/:id", (req, res) => {
  deleteTask(req.params.id);
  res.json({ ok: true });
});
