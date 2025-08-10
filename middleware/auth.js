const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET

const authenticateToken = (req, res, next) => {
  const token = req.cookies.token;
  console.log('Token from cookie:', token); // Debug log

  if (!token) {
    console.log('No token found'); // Debug log
    return res.status(401).json({ message: 'Access denied' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      console.log('Token verification failed:', err); // Debug log
      return res.status(403).json({ message: 'Invalid token' });
    }
    console.log('Decoded token:', decoded); // Debug log
    req.adminId = decoded.id; // Attach user info
    next();
  });
};
const authenticateTokenUser = (req, res, next) => {
  const token = req.cookies.token;
  console.log('Token from cookie:', token); // Debug log

  if (!token) {
    console.log('No token found'); // Debug log
    return res.status(401).json({ message: 'Access denied' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      console.log('Token verification failed:', err); // Debug log
      return res.status(403).json({ message: 'Invalid token' });
    }
    console.log('Decoded token:', decoded); // Debug log
    req.user  = decoded.id; // Attach user info
    next();
  });
};
// Middleware to verify JWT and authenticate the user
const authMiddleware = (req, res, next) => {
  // Get token from Authorization header (format: "Bearer <token>")
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: `No token provided or invalid format ${authHeader}` });
  }

  const token = authHeader.split(' ')[1];

  try {
      // Verify the token
      const decoded = jwt.verify(token, JWT_SECRET);

      // Attach the decoded user info (e.g., userId, role) to the request object
      req.user = decoded; // Assuming the token payload has { userId, role }
      
      next();
  } catch (error) {
      return res.status(401).json({ message: 'Invalid or expired token', error: error.message });
  }
};
// Middleware to check if the user is an admin
const adminMiddleware = (req, res, next) => {
  // First, ensure the user is authenticated
  authenticateTokenUser(req, res, () => {
      // Check if the user has an admin role
      if (!req.user || req.user.role !== 'admin') {
          return res.status(403).json({ message: 'Access denied: Admin privileges required' });
      }
      next();
  });
};
// Optional: Function to generate a JWT (for login/signup routes)
const generateToken = (user) => {
  const payload = {
      userId: user.id,
      role: user.role || 'user', // Default to 'user' if no role specified
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' }); // Token expires in 1 hour
};
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.user || req.admin; // Depending on your auth logic
    if (!user || !allowedRoles.includes(user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}
module.exports = {
  authenticateToken,
  authMiddleware,
  adminMiddleware,
  generateToken,
  requireRole, // Export this if you need to generate tokens elsewhere
};