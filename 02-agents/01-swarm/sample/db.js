// A stand-in database client.
const sessions = {};

async function query(sql) {
  // Pretend to run SQL against Postgres.
  return { rows: [], sql };
}

module.exports = { sessions, query };
