// routes/inventoryRoutes.ts
import { Router } from "express";
import {
  createInventory,
  getInventory,
  getInventoryById,
  updateInventory,
  deleteInventory,
  deductInventory,
  addInventory,
  moveInventory,
  markDefective,
  removeDefective,
  disposeDefective,
} from "../controllers/inventoryController";
import { authenticate, isAdmin } from "../middleware/auth";

const router = Router();

router.use(authenticate);

router.post("/", isAdmin, createInventory);
router.get("/", getInventory);
router.get("/:id", getInventoryById);
router.put("/:id", isAdmin, updateInventory);
router.delete("/:id", isAdmin, deleteInventory);
router.post("/:id/deduct", isAdmin, deductInventory);
router.post("/:id/add", isAdmin, addInventory);
router.post("/:id/move", isAdmin, moveInventory);

// Defective item routes
router.post("/:id/mark-defective", isAdmin, markDefective);
router.post("/:id/remove-defective", isAdmin, removeDefective);
router.post("/:id/dispose-defective", isAdmin, disposeDefective);

export default router;
