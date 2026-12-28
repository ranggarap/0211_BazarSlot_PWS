'use strict';

const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const pg = require('pg');

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || 'development';
const config = require(path.join(__dirname, '..', 'config', 'config.js'))[env];

/*
 * Kolom DATE (OID 1082) dipertahankan sebagai string "YYYY-MM-DD" agar format
 * tanggal pada respons JSON konsisten dengan API sebelumnya.
 */
pg.types.setTypeParser(1082, (value) => value);

const db = {};
let sequelize;

if (config.use_env_variable && process.env[config.use_env_variable]) {
  let connectionUrl = process.env[config.use_env_variable];
  try {
    const parsed = new URL(connectionUrl);
    parsed.searchParams.delete('sslmode');
    connectionUrl = parsed.toString();
  } catch {
    /* biarkan URL apa adanya; error koneksi akan dilaporkan Sequelize */
  }

  sequelize = new Sequelize(connectionUrl, {
    dialect: 'postgres',
    dialectModule: pg,
    dialectOptions: config.dialectOptions || {},
    logging: config.logging === true ? console.log : false,
  });
} else {
  sequelize = new Sequelize(
    config.database,
    config.username,
    config.password,
    {
      host: config.host,
      port: config.port,
      dialect: 'postgres',
      dialectModule: pg,
      dialectOptions: config.dialectOptions || {},
      logging: config.logging === true ? console.log : false,
    }
  );
}

fs.readdirSync(__dirname)
  .filter((file) => (
    file.indexOf('.') !== 0
    && file !== basename
    && file.slice(-3) === '.js'
    && file.indexOf('.test.js') === -1
  ))
  .forEach((file) => {
    const model = require(path.join(__dirname, file))(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
  });

Object.keys(db).forEach((modelName) => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
