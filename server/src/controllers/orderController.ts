import express from "express";
import {
    cancelOrder,
    getAllOrders,
    getOrderDetails,
    placeOrder,
} from "../db/queries/orderQueries.js";

const ORDER_STATUSES = ["placed", "cancelled"];

const createOrder = async (req: express.Request, res: express.Response) => {
    try {
        const { itemId, quantity } = req.body ?? {};

        if (typeof itemId !== "string" || !itemId.trim()) {
            return res.status(400).json({ error: "Invalid itemId" });
        }

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({ error: "Invalid quantity" });
        }

        const result = await placeOrder(itemId, quantity);

        if (result.error === "ITEM_NOT_FOUND") {
            return res.status(404).json({ error: "Item not found" });
        }

        if (result.error === "INSUFFICIENT_STOCK") {
            return res.status(409).json({ error: "Not enough stock" });
        }

        return res.status(201).json(result.order);
    } catch (err) {
        console.error("Error while placing order", err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

const listOrders = async (req: express.Request, res: express.Response) => {
    try {
        const { status } = req.query;

        if (
            status !== undefined &&
            (typeof status !== "string" || !ORDER_STATUSES.includes(status))
        ) {
            return res.status(400).json({ error: "Invalid status" });
        }

        const result = await getAllOrders(status);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Error while getting orders", err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

const orderDetails = async (req: express.Request, res: express.Response) => {
    try {
        const { id } = req.params;

        if (typeof id !== "string") {
            return res.status(400).json({ message: "Invalid orderId" });
        }

        const result = await getOrderDetails(id);

        if (!result) {
            return res.status(404).json({ error: "Order not found" });
        }

        return res.status(200).json(result);
    } catch (err) {
        console.error("Error while getting order details", err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

const cancelOrderById = async (req: express.Request, res: express.Response) => {
    try {
        const { id } = req.params;

        if (typeof id !== "string") {
            return res.status(400).json({ message: "Invalid orderId" });
        }

        const result = await cancelOrder(id);

        if (!result) {
            return res
                .status(404)
                .json({ error: "Order not found or already cancelled" });
        }

        return res.status(200).json(result);
    } catch (err) {
        console.error("Error while cancelling order", err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export { createOrder, listOrders, orderDetails, cancelOrderById };
