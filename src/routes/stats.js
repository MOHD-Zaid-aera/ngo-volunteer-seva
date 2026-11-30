import { Router } from "express";
import { getStats } from "../db.js";

export const statsRouter = Router();

statsRouter.get("/", (req, res) => {
  res.json(getStats());
});

export default statsRouter;
