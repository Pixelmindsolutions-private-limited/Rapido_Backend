import Rider from '../models/Rider.js';

export const authenticateRider = async (req, res, next) => {
  try {
    const rider = req.rider || await Rider.findOne({
      userId: req.user.id
    }).populate('userId', 'name email phoneNumber');

    if (!rider) {
      return res.status(403).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    req.rider = rider;

    next();
  } catch (err) {
    console.error('Rider authentication error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to authenticate rider'
    });
  }
};
