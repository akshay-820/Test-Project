import { Router } from "express";
import {
    cancelOrderById,
    createOrder,
    listOrders,
    orderDetails,
} from "../controllers/orderController.js";

const router = Router();

router.get("/", listOrders);
router.get("/:id", orderDetails);
router.post("/", createOrder);
router.post("/:id/cancel", cancelOrderById);

export default router;
