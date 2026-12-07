import TokenService from '../utils/tokenService.js';

export const authenticateRiderRegistration = (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Verified rider registration token is required'
    });
  }

  const decoded = TokenService.verifyToken(token);
  if (!decoded || decoded.accountType !== 'rider_registration' || decoded.role !== 'rider') {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired rider registration token'
    });
  }

  if (decoded.phoneNumber !== req.body.phoneNumber) {
    return res.status(403).json({
      success: false,
      message: 'The verified phone number does not match the registration phone number'
    });
  }

  next();
};
