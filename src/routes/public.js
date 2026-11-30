import { Router } from "express";
import { getPublicReport, listTasks, listVolunteers } from "../db.js";

export const publicRouter = Router();

publicRouter.get("/stats", (_req, res) => {
  const volunteers = listVolunteers();
  const tasks = listTasks();
  res.set("Cache-Control", "no-store");
  res.json({
    activeVolunteers: volunteers.filter((volunteer) => volunteer.status === "active").length,
    openOpportunities: tasks.filter((task) => task.status === "open").length,
    hoursServed: Math.round(volunteers.reduce((total, volunteer) => total + volunteer.totalHours, 0)),
    tasksCompleted: tasks.filter((task) => task.status === "completed").length,
  });
});

publicRouter.get("/reports", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(getPublicReport());
});

publicRouter.get("/categories", (_req, res) => {
  const categories = [...new Set(
    listTasks()
      .filter((task) => ["open", "full", "ongoing"].includes(task.status))
      .map((task) => task.category)
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));
  res.set("Cache-Control", "no-store");
  res.json(categories);
});

publicRouter.get("/opportunities", (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
  const opportunities = listTasks()
    .filter((task) => ["open", "full", "ongoing"].includes(task.status))
    .filter((task) => !category || task.category.toLowerCase() === category)
    .filter((task) => !query || [
      task.title,
      task.description,
      task.category,
      task.location,
      ...(task.requiredSkills || []),
    ].some((value) => String(value || "").toLowerCase().includes(query)))
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate))
    .map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      category: task.category,
      location: task.location,
      startDate: task.startDate,
      endDate: task.endDate,
      requiredVolunteers: task.requiredVolunteers,
      assignedCount: task.assignedCount,
      requiredSkills: task.requiredSkills,
      status: task.status,
      acceptedCount: task.acceptedCount,
    }));
  res.set("Cache-Control", "no-store");
  res.json(opportunities);
});
