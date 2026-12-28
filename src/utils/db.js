const { QueryTypes } = require('sequelize');
const db = require('../../models');

/**
 * Pembantu query SQL berparameter melalui Sequelize.
 * Semua nilai dikirim sebagai replacements (bukan disambung ke string SQL).
 */
async function all(sql, replacements = [], transaction = null) {
  return db.sequelize.query(sql, {
    replacements,
    type: QueryTypes.SELECT,
    transaction,
  });
}

async function one(sql, replacements = [], transaction = null) {
  const rows = await all(sql, replacements, transaction);
  return rows.length ? rows[0] : null;
}

async function run(sql, replacements = [], transaction = null) {
  const [result, metadata] = await db.sequelize.query(sql, {
    replacements,
    transaction,
  });
  return metadata || result;
}

async function insert(sql, replacements = [], column = 'id', transaction = null) {
  const rows = await db.sequelize.query(`${sql} RETURNING ${column}`, {
    replacements,
    type: QueryTypes.SELECT,
    transaction,
  });
  return Number(rows[0][column]);
}

async function transaction(work) {
  return db.sequelize.transaction(work);
}

module.exports = {
  all,
  one,
  run,
  insert,
  transaction,
};
