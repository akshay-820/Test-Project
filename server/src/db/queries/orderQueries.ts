import pool from "../index.js";

export async function placeOrder(itemId: string, quantity: number) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const itemResult = await client.query(
            `
            SELECT id, price, stock
            FROM items
            WHERE id = $1
            FOR UPDATE;
        `,
            [itemId],
        );

        const item = itemResult.rows[0];

        if (!item) {
            await client.query("ROLLBACK");
            return { error: "ITEM_NOT_FOUND" as const };
        }

        if (item.stock < quantity) {
            await client.query("ROLLBACK");
            return { error: "INSUFFICIENT_STOCK" as const };
        }

        await client.query(
            `
            UPDATE items
            SET stock = $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2;
        `,
            [item.stock - quantity, itemId],
        );

        const orderResult = await client.query(
            `
            INSERT INTO orders(item_id, total_price, quantity)
            VALUES ($1, $2, $3)
            RETURNING id, item_id, quantity, total_price, status, created_at;
        `,
            [itemId, quantity, item.price * quantity],
        );

        await client.query("COMMIT");
        return { order: orderResult.rows[0] };
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

export async function getAllOrders(status?: string) {
    const query = `
        SELECT id, item_id, quantity, total_price, status, created_at
        FROM orders
        WHERE status = 'placed'
          AND ($1::varchar IS NULL OR status = $1)
        ORDER BY created_at DESC;
    `;

    const result = await pool.query(query, [status ?? null]);
    return result.rows;
}

export async function getOrderDetails(id: string) {
    const query = `
        SELECT o.id, o.item_id, i.name AS item_name, o.quantity,
               o.total_price, o.status, o.created_at
        FROM orders o
        JOIN items i ON i.id = o.item_id
        WHERE o.id = $1;
    `;

    const result = await pool.query(query, [id]);
    return result.rows[0];
}

export async function cancelOrder(id: string) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const orderResult = await client.query(
            `
            UPDATE orders
            SET status = 'cancelled'
            WHERE id = $1
              AND status != 'cancelled'
            RETURNING id, item_id, quantity, total_price, status, created_at;
        `,
            [id],
        );

        const order = orderResult.rows[0];

        if (!order) {
            await client.query("ROLLBACK");
            return undefined;
        }

        // Put the ordered quantity back into stock
        await client.query(
            `
            UPDATE items
            SET stock = stock + $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2;
        `,
            [order.quantity, order.item_id],
        );

        await client.query("COMMIT");
        return order;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}
