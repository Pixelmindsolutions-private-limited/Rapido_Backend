import Rider from '../models/Rider.js';
import User from '../models/User.js';
import Ride from '../models/Ride.js';
import RideRequest from '../models/RideRequest.js';
import { calculateDistance } from '../utils/fareCalculator.js';
import Faq from '../models/Faq.js';
import {
  cleanupUploadedProfileImage,
  getProfileImageUrl,
  removeStoredProfileImage
} from '../utils/profileImageUpload.js';

// ==================== RIDER PROFILE ====================
export const getMyProfile = async (req, res) => {
  try {
    const rider = await Rider.findById(req.rider._id)
      .populate('userId', 'name email phoneNumber')
      .select('-__v');
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Rider profile fetched',
      data: { rider }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
      ...(process.env.NODE_ENV === 'development' && { error: err.stack })
    });
  }
};

export const updateMyProfile = async (req, res) => {
  let profileImageUpdated = false;
  try {
    if (req.body.theme !== undefined && !['light', 'dark'].includes(req.body.theme)) {
      return res.status(400).json({
        success: false,
        message: 'Theme must be either light or dark'
      });
    }

    const allowed = ['gender', 'address', 'bank', 'vehicle.color', 'vehicle.image', 'theme'];
    const updates = {};
    allowed.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const previousProfileImage = req.rider.profileImage;
    if (req.file) updates.profileImage = getProfileImageUrl(req.file);

    const rider = await Rider.findOneAndUpdate(
      { _id: req.rider._id },
      { $set: updates },
      { new: true }
    );
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    profileImageUpdated = Boolean(req.file);
    if (req.file && previousProfileImage && previousProfileImage !== rider.profileImage) {
      try {
        await removeStoredProfileImage(previousProfileImage);
      } catch (cleanupError) {
        console.error('Failed to remove the previous rider profile image:', cleanupError);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated',
      data: { rider }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
      ...(process.env.NODE_ENV === 'development' && { error: err.stack })
    });
  } finally {
    if (req.file && !profileImageUpdated) {
      await cleanupUploadedProfileImage(req.file);
    }
  }
};

export const setOnlineStatus = async (req, res) => {
  try {
    const { isOnline } = req.body;
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider not found'
      });
    }
    if (!rider.isApproved) {
      return res.status(403).json({
        success: false,
        message: 'Account not approved'
      });
    }

    rider.isOnline = isOnline;
    await rider.save();
    return res.status(200).json({
      success: true,
      message: `You are now ${isOnline ? 'online' : 'offline'}`,
      data: { isOnline }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
      ...(process.env.NODE_ENV === 'development' && { error: err.stack })
    });
  }
};

// ==================== RIDER LOCATION ====================
export const updateRiderLocation = async (req, res) => {
  try {
    const { latitude, longitude, address } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and longitude are required'
      });
    }

    if (latitude < -90 || latitude > 90) {
      return res.status(400).json({
        success: false,
        message: 'Invalid latitude. Must be between -90 and 90'
      });
    }

    if (longitude < -180 || longitude > 180) {
      return res.status(400).json({
        success: false,
        message: 'Invalid longitude. Must be between -180 and 180'
      });
    }

    const rider = req.rider;
    
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    rider.currentLocation = {
      type: 'Point',
      coordinates: [parseFloat(longitude), parseFloat(latitude)],
      address: address || '',
      updatedAt: new Date()
    };

    await rider.save();

    return res.status(200).json({
      success: true,
      message: 'Rider location updated',
      data: {
        location: rider.currentLocation
      }
    });
  } catch (err) {
    console.error('Update rider location error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update rider location',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

export const getRiderLocation = async (req, res) => {
  try {
    const { riderId } = req.params;

    const rider = await Rider.findById(riderId).select('currentLocation');
    
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Rider location fetched',
      data: {
        location: rider.currentLocation || {
          coordinates: [0, 0],
          address: '',
          updatedAt: null
        }
      }
    });
  } catch (err) {
    console.error('Get rider location error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to get rider location',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ==================== GET RIDER BY ID ====================
export const getRiderById = async (req, res) => {
  try {
    const { riderId } = req.params;

    // ✅ Find rider by ID
    const rider = await Rider.findById(riderId)
      .populate('userId', 'name phoneNumber email')
      .select('name email phoneNumber role fullName dateOfBirth gender address aadhaar pan drivingLicense vehicle bank verificationStatus isApproved isOnline currentLocation rating totalRides totalEarnings createdAt');

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Rider fetched successfully',
      data: { rider }
    });
  } catch (err) {
    console.error('Get rider by ID error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch rider',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};



// ==================== RIDER RIDE FUNCTIONS ====================

// ✅ Helper: Generate 4-digit OTP
// const generateRideOTP = () => {
//   return Math.floor(1000 + Math.random() * 9000).toString();
// };

const generateRideOTP = 1234;

// ✅ Get new ride notifications for active rider
export const getNewRideNotifications = async (req, res) => {
  try {
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    // ✅ Check if rider is approved
    if (!rider.isApproved) {
      return res.status(403).json({
        success: false,
        message: 'Your account is not approved yet'
      });
    }

    // ✅ Check if rider is online
    if (!rider.isOnline) {
      return res.status(403).json({
        success: false,
        message: 'You are offline. Please go online first'
      });
    }

    // ✅ Check if rider has location
    if (!rider.currentLocation || rider.currentLocation.coordinates[0] === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please update your location first'
      });
    }

    // ✅ Get all searching rides (not expired, not rejected by this rider)
    const rides = await RideRequest.find({
      status: 'searching',
      expiresAt: { $gt: new Date() },
      rejectedRiders: { $ne: rider._id }
    })
    .populate('userId', 'name phoneNumber')
    .sort({ createdAt: -1 })
    .limit(20);

    // ✅ If no rides available
    if (rides.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No new ride notifications',
        data: {
          rides: [],
          count: 0,
          riderStatus: {
            isApproved: rider.isApproved,
            isOnline: rider.isOnline,
            hasLocation: true
          }
        }
      });
    }

    // ✅ Calculate distance and filter within 5km
    const nearbyRides = rides.map(ride => {
      const distance = calculateDistance(
        rider.currentLocation.coordinates[1],
        rider.currentLocation.coordinates[0],
        ride.pickup.latitude,
        ride.pickup.longitude
      );
      return {
        rideId: ride._id,
        userId: ride.userId,
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        distance: parseFloat(distance.toFixed(1)),
        fare: ride.fare,
        ladyCaptain: ride.ladyCaptain,
        vehicleType: ride.vehicleType,
        createdAt: ride.createdAt,
        expiresAt: ride.expiresAt
      };
    })
    .filter(ride => ride.distance <= 5)
    .sort((a, b) => a.distance - b.distance);

    return res.status(200).json({
      success: true,
      message: nearbyRides.length > 0 
        ? `Found ${nearbyRides.length} new ride${nearbyRides.length > 1 ? 's' : ''} nearby` 
        : 'No rides available nearby',
      data: {
        rides: nearbyRides,
        count: nearbyRides.length,
        riderStatus: {
          isApproved: rider.isApproved,
          isOnline: rider.isOnline,
          location: {
            latitude: rider.currentLocation.coordinates[1],
            longitude: rider.currentLocation.coordinates[0]
          }
        }
      }
    });
  } catch (err) {
    console.error('Get new ride notifications error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to get new ride notifications',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};


// ✅ Get last 5 rides for rider
export const getLast5Rides = async (req, res) => {
  try {
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const rides = await Ride.find({ riderId: rider._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('userId', 'name phoneNumber');

    return res.status(200).json({
      success: true,
      message: 'Last 5 rides fetched successfully',
      data: {
        rides,
        count: rides.length
      }
    });
  } catch (err) {
    console.error('Get last 5 rides error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch last 5 rides',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Accept a ride with OTP generation
export const acceptRide = async (req, res) => {
  try {
    const { rideId } = req.params;

    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    if (!rider.isApproved) {
      return res.status(403).json({
        success: false,
        message: 'Your account is not approved yet'
      });
    }

    if (!rider.isOnline) {
      return res.status(403).json({
        success: false,
        message: 'You are offline. Please go online first'
      });
    }

    const rideRequest = await RideRequest.findById(rideId);
    if (!rideRequest) {
      return res.status(404).json({
        success: false,
        message: 'Ride request not found'
      });
    }

    if (rideRequest.status !== 'searching') {
      return res.status(400).json({
        success: false,
        message: `Ride request is already ${rideRequest.status}`
      });
    }

    const now = new Date();
    if (rideRequest.expiresAt && now > rideRequest.expiresAt) {
      rideRequest.status = 'expired';
      await rideRequest.save();
      return res.status(400).json({
        success: false,
        message: 'Ride request has expired'
      });
    }

    const user = await User.findById(rideRequest.userId).select('name phoneNumber');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Ride requester not found'
      });
    }

    // ✅ Generate OTP
    const otp = generateRideOTP;
    const otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
    const acceptedAt = new Date();
    const acceptedRequest = await RideRequest.findOneAndUpdate(
      {
        _id: rideRequest._id,
        status: 'searching',
        expiresAt: { $gt: acceptedAt },
        rejectedRiders: { $ne: rider._id }
      },
      {
        $set: {
          status: 'accepted',
          riderId: rider._id,
          acceptedAt
        }
      },
      { new: true }
    );

    if (!acceptedRequest) {
      const currentRequest = await RideRequest.findById(rideRequest._id);
      if (currentRequest?.status === 'searching' && currentRequest.expiresAt <= new Date()) {
        currentRequest.status = 'expired';
        await currentRequest.save();
      }
      return res.status(400).json({
        success: false,
        message: currentRequest?.status === 'searching'
          ? 'Ride request is no longer available to this rider'
          : `Ride request is already ${currentRequest?.status || 'unavailable'}`
      });
    }

    const ride = new Ride({
      _id: acceptedRequest._id,
      userId: acceptedRequest.userId,
      riderId: rider._id,
      pickup: acceptedRequest.pickup,
      dropoff: acceptedRequest.dropoff,
      distance: acceptedRequest.distance,
      fare: acceptedRequest.fare,
      vehicleType: acceptedRequest.vehicleType,
      ladyCaptain: acceptedRequest.ladyCaptain,
      status: 'accepted',
      rejectedRiders: acceptedRequest.rejectedRiders,
      requestedAt: acceptedRequest.requestedAt,
      acceptedAt,
      expiresAt: acceptedRequest.expiresAt,
      rideOTP: {
        code: otp,
        expiresAt: otpExpiry
      }
    });

    try {
      await ride.save();
    } catch (err) {
      await RideRequest.updateOne(
        { _id: acceptedRequest._id, status: 'accepted', riderId: rider._id },
        {
          $set: { status: 'searching', riderId: null },
          $unset: { acceptedAt: 1 }
        }
      );
      throw err;
    }

    const io = req.app.get('io');
    io.to(`user_${ride.userId}`).emit('ride:accepted', {
      rideId: ride._id,
      riderId: rider._id,
      riderDetails: {
        id: rider._id,
        name: rider.fullName,
        phone: rider.phoneNumber || rider.userId?.phoneNumber,
        vehicle: rider.vehicle,
        rating: rider.rating
      },
      otp: otp,
      message: 'Rider accepted your ride! Share this OTP with the rider to start the ride.'
    });

    return res.status(200).json({
      success: true,
      message: 'Ride accepted successfully',
      data: {
        rideId: ride._id,
        status: 'accepted',
        otp: otp,
        otpExpiresIn: '5 minutes',
        user: {
          id: user._id,
          name: user.name,
          phone: user.phoneNumber
        },
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        fare: ride.fare
      }
    });
  } catch (err) {
    console.error('Accept ride error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to accept ride',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Reject a ride
// export const rejectRide = async (req, res) => {
//   try {
//     const { rideId } = req.params;
//     const userId = req.user.id;

//     const rider = await Rider.findOne({ userId });
//     if (!rider) {
//       return res.status(404).json({
//         success: false,
//         message: 'Rider profile not found'
//       });
//     }

//     const ride = await Ride.findById(rideId);
//     if (!ride) {
//       return res.status(404).json({
//         success: false,
//         message: 'Ride not found'
//       });
//     }

//     if (ride.status !== 'searching') {
//       return res.status(400).json({
//         success: false,
//         message: 'Ride is no longer available'
//       });
//     }

//     if (!ride.rejectedRiders) ride.rejectedRiders = [];
//     if (!ride.rejectedRiders.includes(rider._id)) {
//       ride.rejectedRiders.push(rider._id);
//       await ride.save();
//     }

//     const nearbyCount = await Rider.countDocuments({
//       isApproved: true,
//       isOnline: true,
//       'currentLocation.coordinates': {
//         $near: {
//           $geometry: {
//             type: 'Point',
//             coordinates: [ride.pickup.longitude, ride.pickup.latitude]
//           },
//           $maxDistance: 5000
//         }
//       }
//     });

//     const rejectedCount = ride.rejectedRiders.length;

//     const io = req.app.get('io');
//     io.to(`user_${ride.userId}`).emit('ride:rejected', {
//       rideId: ride._id,
//       riderId: rider._id,
//       rejectedCount: rejectedCount,
//       totalRiders: nearbyCount,
//       message: `${rejectedCount}/${nearbyCount} riders declined`
//     });

//     if (rejectedCount >= nearbyCount) {
//       ride.status = 'expired';
//       await ride.save();
//       io.to(`user_${ride.userId}`).emit('ride:expired', {
//         rideId: ride._id,
//         message: 'No riders accepted. Please try again.'
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: 'Ride rejected',
//       data: {
//         rejectedCount,
//         totalRiders: nearbyCount,
//         remaining: nearbyCount - rejectedCount
//       }
//     });
//   } catch (err) {
//     return res.status(500).json({
//       success: false,
//       message: 'Failed to reject ride',
//       ...(process.env.NODE_ENV === 'development' && { error: err.message })
//     });
//   }
// };

export const rejectRide = async (req, res) => {
  try {
    const { rideId } = req.params;
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const rideRequest = await RideRequest.findById(rideId);
    if (!rideRequest) {
      return res.status(404).json({
        success: false,
        message: 'Ride request not found'
      });
    }

    if (rideRequest.status !== 'searching') {
      return res.status(400).json({
        success: false,
        message: 'Ride request is no longer available'
      });
    }

    if (rideRequest.expiresAt && rideRequest.expiresAt <= new Date()) {
      rideRequest.status = 'expired';
      await rideRequest.save();
      return res.status(400).json({
        success: false,
        message: 'Ride request has expired'
      });
    }

    // Track rejected riders
    if (!rideRequest.rejectedRiders) rideRequest.rejectedRiders = [];
    if (!rideRequest.rejectedRiders.some(id => id.toString() === rider._id.toString())) {
      rideRequest.rejectedRiders.push(rider._id);
      await rideRequest.save();
    }

    // ✅ FIX: Use $geoWithin instead of $near
    const nearbyCount = await Rider.countDocuments({
      isApproved: true,
      isOnline: true,
      'currentLocation.coordinates': {
        $geoWithin: {
          $centerSphere: [
            [rideRequest.pickup.longitude, rideRequest.pickup.latitude],
            // Convert 5km to radians (5km / 6378.1km)
            5 / 6378.1
          ]
        }
      }
    });

    const rejectedCount = rideRequest.rejectedRiders.length;

    const io = req.app.get('io');
    io.to(`user_${rideRequest.userId}`).emit('ride:rejected', {
      rideId: rideRequest._id,
      riderId: rider._id,
      rejectedCount: rejectedCount,
      totalRiders: nearbyCount,
      message: `${rejectedCount}/${nearbyCount} riders declined`
    });

    if (rejectedCount >= nearbyCount) {
      rideRequest.status = 'expired';
      await rideRequest.save();
      io.to(`user_${rideRequest.userId}`).emit('ride:expired', {
        rideId: rideRequest._id,
        message: 'No riders accepted. Please try again.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Ride rejected',
      data: {
        rejectedCount,
        totalRiders: nearbyCount,
        remaining: nearbyCount - rejectedCount
      }
    });
  } catch (err) {
    console.error('Reject ride error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to reject ride',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Get ride details for rider
export const getRideDetails = async (req, res) => {
  try {
    const { rideId } = req.params;
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const ride = await Ride.findById(rideId);
    if (!ride) {
      return res.status(404).json({
        success: false,
        message: 'Ride not found'
      });
    }

    if (ride.riderId && ride.riderId.toString() !== rider._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this ride'
      });
    }

    const user = await User.findById(ride.userId).select('name phoneNumber');

    return res.status(200).json({
      success: true,
      data: {
        rideId: ride._id,
        status: ride.status,
        user: {
          id: user._id,
          name: user.name,
          phone: user.phoneNumber
        },
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        distance: ride.distance,
        fare: ride.fare,
        ladyCaptain: ride.ladyCaptain,
        createdAt: ride.createdAt
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to get ride details',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Combined: Verify OTP & Start Ride (NO RESEND OTP)
export const verifyOTPAndStartRide = async (req, res) => {
  try {
    const { rideId } = req.params;
    const { otp } = req.body;

    if (!otp) {
      return res.status(400).json({
        success: false,
        message: 'OTP is required'
      });
    }

    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const ride = await Ride.findById(rideId);
    if (!ride) {
      return res.status(404).json({
        success: false,
        message: 'Ride not found'
      });
    }

    if (ride.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        message: `Ride is ${ride.status}. OTP verification only allowed for accepted rides.`
      });
    }

    if (ride.riderId.toString() !== rider._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to verify this ride'
      });
    }

    if (!ride.rideOTP || !ride.rideOTP.code) {
      return res.status(400).json({
        success: false,
        message: 'OTP not generated for this ride'
      });
    }

    if (new Date() > ride.rideOTP.expiresAt) {
      return res.status(400).json({
        success: false,
        message: 'OTP has expired. Please try again with a new ride request.'
      });
    }

    if (ride.rideOTP.code !== otp) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP. Please try again.'
      });
    }

    // ✅ OTP Verified - Start Ride
    ride.status = 'started';
    ride.otpVerifiedAt = new Date();
    ride.startedAt = new Date();
    ride.rideOTP = undefined;
    await ride.save();

    const io = req.app.get('io');
    io.to(`user_${ride.userId}`).emit('ride:started', {
      rideId: ride._id,
      status: 'started',
      message: 'Ride has started! 🚗'
    });

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully. Ride started!',
      data: {
        rideId: ride._id,
        status: ride.status,
        startedAt: ride.startedAt
      }
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify OTP and start ride',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Complete ride
export const completeRide = async (req, res) => {
  try {
    const { rideId } = req.params;
    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const ride = await Ride.findById(rideId);
    if (!ride) {
      return res.status(404).json({
        success: false,
        message: 'Ride not found'
      });
    }

    if (ride.riderId.toString() !== rider._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to complete this ride'
      });
    }

    if (ride.status !== 'started') {
      return res.status(400).json({
        success: false,
        message: `Cannot complete ${ride.status} ride. Ride must be 'started' first.`
      });
    }

    ride.status = 'completed';
    ride.completedAt = new Date();
    await ride.save();

    const io = req.app.get('io');
    io.to(`user_${ride.userId}`).emit('ride:completed', {
      rideId: ride._id,
      status: 'completed',
      message: 'Ride completed! Please rate your rider. ⭐'
    });

    return res.status(200).json({
      success: true,
      message: 'Ride completed successfully',
      data: {
        rideId: ride._id,
        status: ride.status,
        completedAt: ride.completedAt
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to complete ride',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};

// ✅ Get rider ride history
export const getRiderRides = async (req, res) => {
  try {
    const { status, limit = 20, page = 1 } = req.query;

    const rider = req.rider;
    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const query = { riderId: rider._id };
    if (status) query.status = status;

    const rides = await Ride.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .populate('userId', 'name phoneNumber');

    const total = await Ride.countDocuments(query);

    return res.status(200).json({
      success: true,
      data: {
        rides,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to get ride history',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};


export const getRiderDashboardStats = async (req, res) => {
  try {
    const rider = await Rider.findById(req.rider._id).select(
      'fullName totalRides totalEarnings isOnline onlineSince workSessions'
    );

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: 'Rider profile not found'
      });
    }

    const now = new Date();

    // India timezone date
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now).reduce((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});

    const todayKey = `${parts.year}-${parts.month}-${parts.day}`;

    const todayStart = new Date(`${todayKey}T00:00:00+05:30`);
    const tomorrowStart = new Date(
      todayStart.getTime() + 86400000
    );

    // Monday to Sunday week
    const weekDay = new Date(
      `${todayKey}T00:00:00Z`
    ).getUTCDay();

    const daysSinceMonday = (weekDay + 6) % 7;

    const weekStart = new Date(
      todayStart.getTime() - daysSinceMonday * 86400000
    );

    const nextWeekStart = new Date(
      weekStart.getTime() + 7 * 86400000
    );

    // Fetch ride statistics
    const [
      todayRides,
      weeklyRides,
      allAssigned,
      weeklyCompleted,
      allTimeRideStats
    ] = await Promise.all([

      // Today's completed rides
      Ride.find({
        riderId: rider._id,
        status: 'completed',
        completedAt: {
          $gte: todayStart,
          $lt: tomorrowStart
        }
      }).select('fare startedAt completedAt'),

      // Weekly rides
      Ride.find({
        riderId: rider._id,
        completedAt: {
          $gte: weekStart,
          $lt: nextWeekStart
        }
      }).select('status fare completedAt'),

      // Total assigned rides
      Ride.countDocuments({
        riderId: rider._id,
        status: {
          $in: ['accepted', 'started', 'completed', 'cancelled']
        }
      }),

      // Weekly completed rides
      Ride.countDocuments({
        riderId: rider._id,
        status: 'completed',
        completedAt: {
          $gte: weekStart,
          $lt: nextWeekStart
        }
      }),

      // All-time completed rides and earnings
      Ride.aggregate([
        {
          $match: {
            riderId: rider._id,
            status: 'completed'
          }
        },
        {
          $group: {
            _id: null,
            totalRides: { $sum: 1 },
            totalEarnings: {
              $sum: { $ifNull: ['$fare', 0] }
            }
          }
        }
      ])
    ]);

    // Cancellation statistics
    const [
      cancelledRides,
      totalCancelledRides,
      weeklyAssignedRides
    ] = await Promise.all([

      Ride.countDocuments({
        riderId: rider._id,
        status: 'cancelled',
        updatedAt: {
          $gte: weekStart,
          $lt: nextWeekStart
        }
      }),

      Ride.countDocuments({
        riderId: rider._id,
        status: 'cancelled'
      }),

      Ride.countDocuments({
        riderId: rider._id,
        status: {
          $in: ['accepted', 'started', 'completed', 'cancelled']
        },
        updatedAt: {
          $gte: weekStart,
          $lt: nextWeekStart
        }
      })
    ]);

    // Calculate today's working hours
    let todaySeconds = 0;

    for (const session of rider.workSessions || []) {
      const start = new Date(session.startedAt);

      const end = session.endedAt
        ? new Date(session.endedAt)
        : (rider.isOnline ? now : null);

      if (
        !end ||
        end <= todayStart ||
        start >= tomorrowStart
      ) {
        continue;
      }

      const overlapStart =
        start > todayStart ? start : todayStart;

      const overlapEnd =
        end < tomorrowStart ? end : tomorrowStart;

      todaySeconds += Math.max(
        0,
        Math.floor((overlapEnd - overlapStart) / 1000)
      );
    }

    // Support existing online riders without session records
    if (
      rider.isOnline &&
      rider.onlineSince &&
      !(rider.workSessions || []).some(
        session => !session.endedAt
      )
    ) {
      const start = new Date(rider.onlineSince);

      todaySeconds += Math.max(
        0,
        Math.floor(
          (now - (start > todayStart ? start : todayStart)) / 1000
        )
      );
    }

    // 8-hour daily target
    const targetSeconds = 8 * 60 * 60;

    const targetPercentage = Math.min(
      100,
      Number(
        ((todaySeconds / targetSeconds) * 100).toFixed(2)
      )
    );

    // Today's earnings
    const completedTodayEarnings = todayRides.reduce(
      (sum, ride) => sum + (Number(ride.fare) || 0),
      0
    );

    // Weekly earnings
    const weeklyEarnings = weeklyRides
      .filter(ride => ride.status === 'completed')
      .reduce(
        (sum, ride) => sum + (Number(ride.fare) || 0),
        0
      );

    // Cancellation percentages
    const cancellationRate = allAssigned > 0
      ? Number(
          ((totalCancelledRides / allAssigned) * 100).toFixed(2)
        )
      : 0;

    const weeklyCancellationRate = weeklyAssignedRides > 0
      ? Number(
          ((cancelledRides / weeklyAssignedRides) * 100).toFixed(2)
        )
      : 0;

    const totalStats = allTimeRideStats[0] || {
      totalRides: 0,
      totalEarnings: 0
    };

    return res.status(200).json({
      success: true,
      message: 'Rider dashboard statistics fetched successfully',

      data: {
        rider: {
          id: rider._id,
          name: rider.fullName
        },

        totalEarnings: Number(
          totalStats.totalEarnings.toFixed(2)
        ),

        today: {
          date: todayKey,
          rides: todayRides.length,
          earnings: Number(
            completedTodayEarnings.toFixed(2)
          ),

          workingSeconds: todaySeconds,

          workingHours: Number(
            (todaySeconds / 3600).toFixed(2)
          ),

          targetHours: 8,
          targetPercentage,

          remainingSeconds: Math.max(
            0,
            targetSeconds - todaySeconds
          ),

          targetCompleted: todaySeconds >= targetSeconds
        },

        thisWeek: {
          startDate: todayKeyForDate(weekStart),
          completedRides: weeklyCompleted,

          earnings: Number(
            weeklyEarnings.toFixed(2)
          ),

          cancelledRides,
          cancellationRate: weeklyCancellationRate
        },

        totalRides: totalStats.totalRides,

        cancellation: {
          rate: cancellationRate,
          cancelledRides: totalCancelledRides,
          assignedRides: allAssigned,

          note: 'Includes all assigned cancelled rides.'
        },

        weeklyBonus: {
          amount: 0,
          configured: false,
          note: 'Weekly bonus rules are not configured.'
        },

        currency: 'INR',
        timezone: 'Asia/Kolkata'
      }
    });

  } catch (err) {
    console.error(
      'Get rider dashboard stats error:',
      err
    );

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch rider dashboard statistics',

      ...(process.env.NODE_ENV === 'development' && {
        error: err.message
      })
    });
  }
};


// India timezone date helper
function todayKeyForDate(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

// ==================== RIDER - FAQ ====================
export const getFaqsForRider = async (req, res) => {
  try {
    // Optional: rider can request a specific FAQ set by name, otherwise return all active
    const { name } = req.query;

    const filter = { isActive: true };
    if (name) filter.name = name.trim();

    const faqs = await Faq.find(filter).sort({ createdAt: -1 });

    if (name && faqs.length === 0) {
      return res.status(404).json({
        success: false,
        message: `FAQ set '${name}' not found`
      });
    }

    return res.status(200).json({
      success: true,
      message: 'FAQs fetched successfully',
      data: {
        faqs,
        count: faqs.length
      }
    });
  } catch (err) {
    console.error('Get FAQs error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch FAQs',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};