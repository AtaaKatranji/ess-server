const { Sequelize } = require('sequelize');
const { Admin, Institution } = require('../models');
const UserServices = require('../services/user_services');
const { body, validationResult } = require('express-validator');

exports.createAdmin = [
  body('name').notEmpty().isLength({ min: 3, max: 50 }),
  body('phoneNumber').notEmpty().isMobilePhone(),
  body('password').notEmpty().isLength({ min: 8 }),
  body('role').optional().isIn(['admin', 'manager']),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }
      const { name, phoneNumber, password, role } = req.body;
      const newAdmin = await Admin.create({ name, phoneNumber, password, role: role || 'manager' });
      const adminData = newAdmin.toJSON();
      // { attributes: { exclude: ['password'] } }
      delete adminData.password;
      return res.status(201).json({
        message: 'Admin created successfully',
        data: { admin: adminData }
      });
    } catch (error) {
      console.error(error);
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(400).json({ message: 'Phone number already in use' });
      }
      return res.status(500).json({ message: 'Server error' });
    }
  }
];

exports.getAdminById = async (req, res) => {
  try {
    const adminId = req.params.id;
    if (!Number.isInteger(+adminId) || +adminId <= 0) {
      return res.status(400).json({ message: 'Invalid admin ID' });
    }
    const admin = await Admin.findByPk(adminId, {
      include: [{ model: Institution, as: 'institutions' }],
      attributes: { exclude: ['password'] }
    });
    if (!admin) {
      return res.status(404).json({ message: 'Admin not found' });
    }
    return res.status(200).json({ message: 'Admin retrieved successfully', data: admin });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.updateAdmin = [
  body('name').optional().isLength({ min: 3, max: 50 }),
  body('phoneNumber').optional().isMobilePhone(),
  body('role').optional().isIn(['admin', 'manager']),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }
      const adminId = req.params.id;
      const { name, phoneNumber } = req.body;
      const updates = {};
      if (name) updates.name = name;
      if (phoneNumber) updates.phoneNumber = phoneNumber;
      if (role) updates.role = role;
      updates.updatedAt = Sequelize.fn('NOW');
      const [updatedRows, [updatedAdmin]] = await Admin.update(
        updates,
        { where: { id: adminId }, returning: true }
      );
      if (updatedRows === 0) {
        return res.status(404).json({ message: 'Admin not found' });
      }
      const adminData = updatedAdmin.toJSON({ attributes: { exclude: ['password'] } });
      return res.status(200).json({
        message: 'Admin updated successfully',
        admin: adminData
      });
    } catch (error) {
      console.error(error);
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(400).json({ message: 'Phone number already in use' });
      }
      return res.status(500).json({ message: 'Server error' });
    }
  }
];

exports.deleteAdmin = async (req, res) => {
  try {
    const adminId = req.params.id;
    if (!Number.isInteger(+adminId) || +adminId <= 0) {
      return res.status(400).json({ message: 'Invalid admin ID' });
    }
    const institutionCount = await Institution.count({ where: { adminId } });
    if (institutionCount > 0) {
      return res.status(400).json({ message: 'Cannot delete admin with associated institutions' });
    }
    const deletedRows = await Admin.destroy({ where: { id: adminId } });
    if (deletedRows === 0) {
      return res.status(404).json({ message: 'Admin not found' });
    }
    return res.status(200).json({ message: 'Admin deleted successfully' });
  } catch (error) {
    console.error(error);
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(400).json({ message: 'Cannot delete admin due to dependent records' });
    }
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.signIn = [
  body('phoneNumber').notEmpty().isMobilePhone(),
  body('password').notEmpty(),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }
      const { phoneNumber, password } = req.body;
      const admin = await Admin.findOne({ where: { phoneNumber } });
      if (!admin || !(await admin.comparePassword(password))) {
        return res.status(400).json({ message: 'Invalid phone number or password' });
      }
      const tokenData = { id: admin.id, phoneNumber: admin.phoneNumber, name: admin.name, role: admin.role };
      const token = await UserServices.generateAccessToken(tokenData, process.env.JWT_SECRET, "30d");
      // res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.cookie('authToken', token, {
        httpOnly: true,
        secure: false,
        // process.env.NODE_ENV === 'production'
        sameSite: 'Lax',
        // process.env.NODE_ENV === 'production' ? 'None' : 'Lax'
        maxAge: 24 * 60 * 60 * 1000,
        // path: '/',
      });
      return res.status(200).json({ message: 'Login successful', data: { adminId: admin.id, role: admin.role } });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: 'Internal Server Error' });
    }
  }
];

exports.isValidAdminId = async (adminId) => {
  try {
    const admin = await Admin.findByPk(adminId);
    console.log("this isValid ", admin);
    return admin !== null;
  } catch (error) {
    console.error('Error checking admin ID:', error);
    return false;
  }
};