import { beforeEach, describe, expect, it, vi } from "vitest";

const client = { query: vi.fn(), release: vi.fn() };

vi.mock("../src/db/index.js", () => ({
    default: { query: vi.fn(), connect: vi.fn() },
}));

import pool from "../src/db/index.js";
import {
    cancelOrder,
    getAllOrders,
    placeOrder,
} from "../src/db/queries/orderQueries.js";

const query = vi.mocked(pool.query) as unknown as ReturnType<typeof vi.fn>;
const connect = vi.mocked(pool.connect) as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
    query.mockReset();
    client.query.mockReset();
    client.release.mockReset();
    connect.mockResolvedValue(client);
});

describe("placeOrder", () => {
    it("decrements stock and inserts the order in one transaction", async () => {
        const order = { id: "o1", quantity: 2, total_price: 20 };
        client.query
            .mockResolvedValueOnce({}) // BEGIN
            .mockResolvedValueOnce({ rows: [{ id: "i1", price: 10, stock: 5 }] })
            .mockResolvedValueOnce({}) // UPDATE items
            .mockResolvedValueOnce({ rows: [order] })
            .mockResolvedValueOnce({}); // COMMIT

        await expect(placeOrder("i1", 2)).resolves.toEqual({ order });
        expect(client.query.mock.calls[2]?.[1]).toEqual([3, "i1"]);
        expect(client.query.mock.calls[3]?.[1]).toEqual(["i1", 2, 20]);
        expect(client.query.mock.calls[4]?.[0]).toBe("COMMIT");
        expect(client.release).toHaveBeenCalled();
    });

    it("rolls back when stock is insufficient", async () => {
        client.query
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({ rows: [{ id: "i1", price: 10, stock: 1 }] })
            .mockResolvedValueOnce({});

        await expect(placeOrder("i1", 2)).resolves.toEqual({
            error: "INSUFFICIENT_STOCK",
        });
        expect(client.query.mock.calls[2]?.[0]).toBe("ROLLBACK");
        expect(client.release).toHaveBeenCalled();
    });

    it("rolls back when the item does not exist", async () => {
        client.query
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({});

        await expect(placeOrder("nope", 1)).resolves.toEqual({
            error: "ITEM_NOT_FOUND",
        });
    });
});

describe("getAllOrders", () => {
    it("passes null when no status filter is given", async () => {
        query.mockResolvedValue({ rows: [] });

        await getAllOrders();

        expect(query.mock.calls[0]?.[1]).toEqual([null]);
    });
});

describe("cancelOrder", () => {
    it("restores the ordered quantity to stock", async () => {
        const order = { id: "o1", item_id: "i1", quantity: 3 };
        client.query
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({ rows: [order] })
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({});

        await expect(cancelOrder("o1")).resolves.toEqual(order);
        expect(client.query.mock.calls[2]?.[1]).toEqual([3, "i1"]);
    });

    it("returns undefined when the order is missing or already cancelled", async () => {
        client.query
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({});

        await expect(cancelOrder("o1")).resolves.toBeUndefined();
    });
});
