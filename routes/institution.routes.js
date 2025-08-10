const express = require('express');
const router = express.Router();
const { authenticateToken, requireRole } = require('../middleware/auth');

const { 
    createInstitution, 
    getInstitutionById, 
    updateInstitution, 
    deleteInstitution, 
    generateNewUniqueKey, 
    getAllInstitutions,
    getInstitutionBySlug,
    getAllAdminInstitutions,
    checkName,
    getNetworks,
    getVersionNetworks,
} = require('../controllers/institution.controller');
const validateInstitution = require('../validators/validateInstitution');

// Routes with :id or :slug (specific resources first)
router.get('/institutions/:id', authenticateToken, getInstitutionById); // Added authentication
router.put('/institutions/:slug', authenticateToken, validateInstitution, updateInstitution);
router.delete('/institutions/:slug', authenticateToken, deleteInstitution);
router.patch('/institutions/:id/generate-key', authenticateToken, generateNewUniqueKey);
router.get('/institutions/slug/:slug', authenticateToken, getInstitutionBySlug);

// Admin-specific routes
router.post('/admin-institutions', authenticateToken, getAllAdminInstitutions); // Renamed for clarity

// General routes
router.post('/institutions', authenticateToken,  requireRole('admin'), validateInstitution, createInstitution);
router.get('/institutions', authenticateToken, getAllInstitutions);
router.post('/check-name', authenticateToken, checkName);
router.get('/networks',  getNetworks); // Changed to GET, adjust controller if needed
router.get('/networks/version', getVersionNetworks);
module.exports = router;