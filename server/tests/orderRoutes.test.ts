import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../src/db/queries/orderQueries.js", () => ({
    cancelOrder: vi.fn(),
    getAllOrders: vi.fn(),
    getOrderDetails: vi.fn(),
    placeOrder: vi.fn(),
}));

import * as queries from "../src/db/queries/orderQueries.js";
import orderRoutes from "../src/routes/order.js";

const q = vi.mocked(queries);

const app = express();
app.use(express.json());
app.use("/orders", orderRoutes);

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("order routes", () => {
    it("POST /orders places an order", async () => {
        const order = { id: "o1", item_id: "i1", quantity: 2 };
        q.placeOrder.mockResolvedValue({ order });

        const res = await request(app)
            .post("/orders")
            .send({ itemId: "i1", quantity: 2 });

        expect(res.status).toBe(201);
        expect(res.body).toEqual(order);
        expect(q.placeOrder).toHaveBeenCalledWith("i1", 2);
    });

    it("POST /orders rejects a non-positive quantity", async () => {
        const res = await request(app)
            .post("/orders")
            .send({ itemId: "i1", quantity: 0 });

        expect(res.status).toBe(400);
        expect(q.placeOrder).not.toHaveBeenCalled();
    });

    it("POST /orders returns 404 for unknown item", async () => {
        q.placeOrder.mockResolvedValue({ error: "ITEM_NOT_FOUND" });

        const res = await request(app)
            .post("/orders")
            .send({ itemId: "nope", quantity: 1 });

        expect(res.status).toBe(404);
    });

    it("POST /orders returns 409 when stock is too low", async () => {
        q.placeOrder.mockResolvedValue({ error: "INSUFFICIENT_STOCK" });

        const res = await request(app)
            .post("/orders")
            .send({ itemId: "i1", quantity: 99 });

        expect(res.status).toBe(409);
    });

    it("GET /orders filters by status", async () => {
        q.getAllOrders.mockResolvedValue([]);

        const res = await request(app).get("/orders?status=cancelled");

        expect(res.status).toBe(200);
        expect(q.getAllOrders).toHaveBeenCalledWith("cancelled");
    });

    it("GET /orders rejects an unknown status", async () => {
        const res = await request(app).get("/orders?status=shipped");

        expect(res.status).toBe(400);
        expect(q.getAllOrders).not.toHaveBeenCalled();
    });

    it("GET /orders/:id returns 404 for unknown order", async () => {
        q.getOrderDetails.mockResolvedValue(undefined);

        const res = await request(app).get("/orders/nope");

        expect(res.status).toBe(404);
    });

    it("POST /orders/:id/cancel cancels an order", async () => {
        q.cancelOrder.mockResolvedValue({ id: "o1", status: "cancelled" });

        const res = await request(app).post("/orders/o1/cancel");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ id: "o1", status: "cancelled" });
    });

    it("POST /orders/:id/cancel returns 500 when the query fails", async () => {
        q.cancelOrder.mockRejectedValue(new Error("db down"));

        const res = await request(app).post("/orders/o1/cancel");

        expect(res.status).toBe(500);
    });
});
