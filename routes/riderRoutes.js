import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { authenticateRider } from '../middleware/authenticateRider.js';
import * as riderController from '../controllers/riderController.js';
import { uploadProfileImage } from '../utils/profileImageUpload.js';

const router = express.Router();

// ==================== RIDER PROFILE ====================
router.get('/profile', authenticate, authenticateRider, riderController.getMyProfile);
router.put('/profile', authenticate, authenticateRider, uploadProfileImage, riderController.updateMyProfile);
router.put('/online-status', authenticate, authenticateRider, riderController.setOnlineStatus);

// ==================== RIDER LOCATION ====================
router.put('/location', authenticate, authenticateRider, riderController.updateRiderLocation);
router.get('/location/:riderId', authenticate, riderController.getRiderLocation);

// ==================== RIDER NEW RIDES ====================
router.get('/rides/new', authenticate, authenticateRider, riderController.getNewRideNotifications);
router.get('/rides/last-5', authenticate, authenticateRider, riderController.getLast5Rides);

// ==================== RIDER FAQ ====================
router.get('/faqs', authenticate, authenticateRider, riderController.getFaqsForRider);

// ==================== RIDER RIDES ====================
router.put('/ride/accept/:rideId', authenticate, authenticateRider, riderController.acceptRide);
router.put('/ride/reject/:rideId', authenticate, authenticateRider, riderController.rejectRide);
router.put('/ride/verify-start/:rideId', authenticate, authenticateRider, riderController.verifyOTPAndStartRide);
router.put('/ride/complete/:rideId', authenticate, authenticateRider, riderController.completeRide);
router.get('/ride/details/:rideId', authenticate, authenticateRider, riderController.getRideDetails);
router.get('/ride/history', authenticate, authenticateRider, riderController.getRiderRides);
router.get('/dashboard/stats', authenticate, authenticateRider, riderController.getRiderDashboardStats);

// ==================== RIDER DETAILS ====================
// ⚠️ MUST BE LAST — this param route matches any single segment
router.get('/:riderId', riderController.getRiderById);

export default router;