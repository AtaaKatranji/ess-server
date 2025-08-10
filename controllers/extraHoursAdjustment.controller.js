const { ExtraHoursAdjustment } = require('../models'); // Adjust path based on your setup

// Create a new adjustment
exports.createExtraHoursAdjustment = async (req, res) => {
  try {
    const adjustment = await ExtraHoursAdjustment.create(req.body);
    res.status(201).json(adjustment);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get all adjustments
exports.getAllExtraHoursAdjustments = async (req, res) => {
  try {
    const adjustments = await ExtraHoursAdjustment.findAll();
    res.status(200).json(adjustments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get adjustment by ID
exports.getExtraHoursAdjustmentById = async (req, res) => {
  try {
    const adjustment = await ExtraHoursAdjustment.findByPk(req.params.id);
    if (!adjustment) {
      return res.status(404).json({ error: 'Adjustment not found' });
    }
    res.status(200).json(adjustment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Delete adjustment by ID
exports.deleteExtraHoursAdjustment = async (req, res) => {
  try {
    const adjustment = await ExtraHoursAdjustment.findByPk(req.params.id);
    if (!adjustment) {
      return res.status(404).json({ error: 'Adjustment not found' });
    }
    await adjustment.destroy();
    res.status(200).json({ message: 'Adjustment deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get adjustments by userId and month
exports.getAdjustmentsByEmployeeAndMonth = async (req, res) => {
  const { userId, month } = req.body;
  if (!userId || !month) {
    return res.status(400).json({ error: 'userId and month are required' });
  }

  try {
    const adjustments = await ExtraHoursAdjustment.findAll({
      where: {
        userId: userId, // No need for ObjectId conversion
        yearMonth: parseInt(month, 10),
      },
    });
    res.status(200).json(adjustments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};