// config/db.js
const { Sequelize } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(
  process.env.DB_NAME || 'ae-efa-ssefsa',
  process.env.DB_USER || 'es',
  process.env.DB_PASSWORD || '0',
  {
    host: process.env.DB_HOST || '127.0.0.1',
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

const syncDatabase = async () => {
  try {
    await sequelize.authenticate();
    console.log('MySQL connection established successfully.');

    // Import models
    const { Admin, Institution, User, Shift, CheckInOut, ExtraHoursAdjustment, Leave, AnnualLeave, EmployeeBreak, BreakUsed } = require('../models');

    // Sync all models
    await sequelize.sync({ force: false }); // force: false to not drop existing tables
    console.log('Database synced successfully');
  } catch (error) {
    console.error('Unable to connect to the database fk:', error);
    process.exit(1);
  }
};

module.exports = {
  sequelize,
  syncDatabase
};