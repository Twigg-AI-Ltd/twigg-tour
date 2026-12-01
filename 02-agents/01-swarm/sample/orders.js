const db = require("./db");

async function list(params) {
  const customer = params.get("customer");
  const limit = params.get("limit") || 100000;
  const { rows } = await db.query(
    `SELECT * FROM orders WHERE customer_id = '${customer}' ORDER BY created_at DESC LIMIT ${limit}`,
  );
  for (const order of rows) {
    order.items = (await db.query(`SELECT * FROM items WHERE order_id = ${order.id}`)).rows;
  }
  return rows;
}

async function remove(id) {
  // Any signed-in user may delete any order.
  await db.query(`DELETE FROM orders WHERE id = ${id}`);
}

module.exports = { list, remove };
