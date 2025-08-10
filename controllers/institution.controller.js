// controllers/institution.controller.js

const { Institution, Admin } = require('../models'); // Import Sequelize models
const { isValidAdminId } = require('./admin.controller');

// Create institution
exports.createInstitution = async (req, res, next) => {
    try {
        const { name, address, keyNumber, macAddresses, image } = req.body;
        const adminId = req.adminId;
        const isValid = await isValidAdminId(adminId);
        if (!Array.isArray(macAddresses)) {
            return res.status(400).json({ message: 'macAddresses must be an array' });
          }
          for (const item of macAddresses) {
            if (!item.wifiName || !item.macAddress) {
              return res.status(400).json({ message: 'Each macAddress entry must have wifiName and macAddress' });
            }
          }
        if (!isValid) {
            return res.status(400).json({ message: 'Invalid admin ID' });
        }

        const institution = await Institution.create({
            adminId,
            name,
            address,
            uniqueKey: keyNumber, // Renamed from keyNumber to match model
            macAddresses,
            image,
            slug: name.toLowerCase().replace(/\s+/g, '-') // Basic slug generation
        });

        res.status(201).json({ adminId, institution });
    } catch (error) {
        console.error(error);
        res.status(400).json({ message: error.message});
        next(error);
    }
};

// Get all institutions
exports.getAllInstitutions = async (req, res) => {
    try {
        const institutions = await Institution.findAll();
        res.status(200).json(institutions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get all institutions by adminId
exports.getAllAdminInstitutions = async (req, res) => {
    try {
        const { adminId } = req.body; // Assuming from body or middleware
        console.log('Admin ID:', adminId);

        const institutions = await Institution.findAll({
            where: { adminId }
        });

        // res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.status(200).json(institutions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get institution by ID
exports.getInstitutionById = async (req, res) => {
    try {
        const institution = await Institution.findByPk(req.params.id);
        if (!institution) {
            return res.status(404).json({ message: 'Institution not found' });
        }
        res.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.status(200).json(institution);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get institution by slug
exports.getInstitutionBySlug = async (req, res) => {
    try {
        const institution = await Institution.findOne({
            where: { slug: req.params.slug }
        });

        if (!institution) {
            return res.status(404).json({ message: 'Institution not found' });
        }

        res.status(200).json(institution);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Update institution
exports.updateInstitution = async (req, res) => {
    try {
        const { name, address, keyNumber, macAddresses, image } = req.body;
        const { slug } = req.params;
        const adminId = req.adminId; // From middleware

        // Perform the update
        const updatedRows = await Institution.update(
            {
                name,
                address,
                uniqueKey: keyNumber,
                macAddresses, // JSON field, no need to stringify
                image,
                adminId
            },
            {
                where: { slug }
            }
        );

        // Check if any rows were updated
        if (updatedRows[0] === 0) { // updatedRows is [count] in MySQL
            return res.status(404).json({ message: 'Institution not found' });
        }

        // Fetch the updated institution
        const updatedInstitution = await Institution.findOne({
            where: { slug }
        });

        res.status(200).json(updatedInstitution);
    } catch (error) {
        console.error('Update error:', error);
        res.status(400).json({ message: error.message });
    }
};

// Delete institution
exports.deleteInstitution = async (req, res) => {
    try {
        const deletedRows = await Institution.destroy({
            where: { slug: req.params.slug }
        });

        if (deletedRows === 0) {
            return res.status(404).json({ message: 'Institution not found' });
        }

        res.status(200).json({ message: 'Institution deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Generate new unique key
exports.generateNewUniqueKey = async (req, res) => {
    try {
        const newKey = Math.random().toString(36).substr(2, 9).toUpperCase();

        const [updatedRows, [updatedInstitution]] = await Institution.update(
            { uniqueKey: newKey },
            {
                where: { id: req.params.id },
                returning: true
            }
        );

        if (updatedRows === 0) {
            return res.status(404).json({ message: 'Institution not found' });
        }

        res.status(200).json(updatedInstitution);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Check if institution name exists for an admin
exports.checkName = async (req, res) => {
    const { adminId, name } = req.body;
    console.log(req.body);

    try {
        const institutionExists = await Institution.findOne({
            where: { adminId, name }
        });

        res.json({ exists: !!institutionExists });
    } catch (error) {
        console.error('Error checking institution name:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Get networks (macAddresses) by uniqueKey
exports.getNetworks = async (req, res) => {
    try {
        const institution = await Institution.findOne({
            where: { uniqueKey: req.query.uniqueKey } // Changed from req.body
        });

        if (!institution) {
            return res.status(404).json({ message: 'Institution not found' });
        }

        const networksList = institution.macAddresses || [];
        res.status(200).json(networksList);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: error.message });
    }
};

exports.getVersionNetworks = async (req, res) => {
    try {
      const { uniqueKey } = req.query;
      const institution = await Institution.findOne({
        where: { uniqueKey },
        attributes: ['updatedAt']
      });
  
      if (!institution) {
        return res.status(404).json({ message: 'Institution not found' });
      }
  
      return res.json({ lastUpdated: institution.updatedAt });
    } catch (error) {
      console.error('Error fetching version:', error);
      res.status(500).json({ message: 'Server error' });
    }
  }