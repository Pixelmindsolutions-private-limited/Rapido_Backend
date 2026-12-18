import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import * as userController from '../controllers/userController.js';
import { uploadProfileImage } from '../utils/profileImageUpload.js';

const router = express.Router();

// ==================== USER PROFILE ====================
router.get('/profile', authenticate, authorize('user'), userController.getProfile);
router.put('/profile', authenticate, authorize('user'), uploadProfileImage, userController.updateProfile);

// ==================== USER LOCATION ====================
router.put('/location', authenticate, authorize('user'), userController.updateUserLocation);
router.get('/location', authenticate, authorize('user'), userController.getUserLocation);
router.get('/nearby/riders', authenticate, authorize('user'), userController.findNearbyRiders);

router.post('/ride/estimate', authenticate, authorize('user'), userController.getFareEstimate);

// ==================== USER RIDES ====================
router.post('/ride/request', authenticate, authorize('user'), userController.requestRide);
router.delete('/ride/request/:requestId', authenticate, authorize('user'), userController.cancelRideRequest);
router.get('/ride/status/:rideId', authenticate, authorize('user'), userController.getRideStatus);
router.put('/ride/cancel/:rideId', authenticate, authorize('user'), userController.cancelRide);
router.get('/ride/history', authenticate, authorize('user'), userController.getRideHistory);

export default router;