const { sequelize } = require('../config/db');

const AdminModel = require('./admin');
const Admin = AdminModel(sequelize);
const Institution = require('./institution')(sequelize);
const Shift = require('./shift')(sequelize);
const User = require('./user')(sequelize);
const CheckInOut = require('./checkInOut')(sequelize);
const Leave = require('./leave')(sequelize);
const AnnualLeave = require('./annualLeave')(sequelize);
const BreakType = require('./breakType')(sequelize);
const EmployeeBreak = require('./employeeBreak')(sequelize);
const BreakUsed = require('./breakUsed')(sequelize);
const ExtraHoursAdjustment = require('./extraHoursAdjustment.model')(sequelize);
const PublicHoliday = require('./publicHoliday')(sequelize);
const NotificationLog = require('./notificationLog')(sequelize);
// admin-institution relationship
Admin.hasMany(Institution, { foreignKey: 'adminId', as: 'institutions' });
Institution.belongsTo(Admin, { foreignKey: 'adminId', as: 'admin' });

// Institution-User relationship
Institution.hasMany(User, { foreignKey: 'institutionId', as: 'employees' });
User.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });

// Institution to Shift (One-to-Many)
Institution.hasMany(Shift, { foreignKey: 'institutionId', as: 'shifts' });
Shift.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });

// Shift-User relationship
Shift.hasMany(User, { foreignKey: 'shiftId', as: 'employees' });
User.belongsTo(Shift, { foreignKey: 'shiftId', as: 'shift' });

// User-CheckInOut relationship
User.hasMany(CheckInOut, { foreignKey: 'userId', as: 'checkInOuts' });
CheckInOut.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User to Leave (One-to-Many)
User.hasMany(Leave, { foreignKey: 'userId', as: 'leaves' });
Leave.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User to AnnualLeave (One-to-Many)
User.hasMany(AnnualLeave, { foreignKey: 'userId', as: 'annualLeaves' });
AnnualLeave.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Shift to BreakType (One-to-Many)
Shift.hasMany(BreakType, { foreignKey: 'shiftId', as: 'breakTypes' });
BreakType.belongsTo(Shift, { foreignKey: 'shiftId', as: 'shift' });

// User to EmployeeBreak (One-to-Many)
User.hasMany(EmployeeBreak, { foreignKey: 'userId', as: 'employeeBreaks' });
EmployeeBreak.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// BreakType to EmployeeBreak (One-to-Many)
BreakType.hasMany(EmployeeBreak, { foreignKey: 'breakTypeId', as: 'employeeBreaks' });
EmployeeBreak.belongsTo(BreakType, { foreignKey: 'breakTypeId', as: 'breakType' });

// User to BreakUsed (One-to-Many)
User.hasMany(BreakUsed, { foreignKey: 'userId', as: 'breaksUsed' });
BreakUsed.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// BreakType to BreakUsed (One-to-Many)
BreakType.hasMany(BreakUsed, { foreignKey: 'breakTypeId', as: 'breaksUsed' });
BreakUsed.belongsTo(BreakType, { foreignKey: 'breakTypeId', as: 'breakType' });

// User to ExtraHoursAdjustment (One-to-Many)
ExtraHoursAdjustment.belongsTo(User, { foreignKey: 'userId', as: 'user' });


// Institution to PublicHoliday (One-to-Many)
Institution.hasMany(PublicHoliday, { foreignKey: 'institutionId', as: 'publicHolidays' });
PublicHoliday.belongsTo(Institution, { foreignKey: 'institutionId', as: 'institution' });

// User to NotificationLog (One-to-Many)
User.hasMany(NotificationLog, { foreignKey: 'userId', as: 'notifications' });
NotificationLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

module.exports = {
  sequelize,
  Admin,
  User,
  Shift,
  Institution,
  CheckInOut,
  Leave,
  AnnualLeave,
  BreakType,
  EmployeeBreak,
  BreakUsed,
  ExtraHoursAdjustment,
  PublicHoliday,
  NotificationLog,
};