import User from '../models/User.js';
import Rider from '../models/Rider.js';
import RiderRegistrationOtp from '../models/RiderRegistrationOtp.js';
import Admin from '../models/Admin.js';
import OTPService from '../utils/otpService.js';
import TokenService from '../utils/tokenService.js';
import { authenticateRiderRegistration } from '../middleware/authenticateRiderRegistration.js';
import { body, validationResult } from 'express-validator';

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(e => e.msg)
    });
  }
  next();
};

// ==================== ADMIN REGISTRATION ====================
export const registerAdmin = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[1-9]\d{9,14}$/).withMessage('Invalid phone number format'),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('role')
    .optional()
    .isIn(['admin', 'super_admin']).withMessage('Role must be admin or super_admin'),
  validate,
  async (req, res) => {
    try {
      const { name, email, phoneNumber, password, role } = req.body;

      const existingAdmin = await Admin.findOne({ 
        $or: [{ email }, { phoneNumber }] 
      });

      if (existingAdmin) {
        return res.status(400).json({
          success: false,
          message: 'Admin with this email or phone already exists'
        });
      }

      const admin = new Admin({
        name,
        email,
        phoneNumber,
        password,
        role: role || 'admin'
      });

      await admin.save();

      const token = TokenService.getToken(admin);

      return res.status(201).json({
        success: true,
        message: 'Admin registered successfully',
        data: {
          admin: {
            id: admin._id,
            name: admin.name,
            email: admin.email,
            phoneNumber: admin.phoneNumber,
            role: admin.role
          }
        },
        token: token.token,
        expiresIn: token.expiresIn
      });
    } catch (err) {
      console.error('Admin registration error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to register admin',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== ADMIN LOGIN ====================
export const adminLogin = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  validate,
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const admin = await Admin.findOne({ email, isActive: true });
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }

      const isValid = await admin.comparePassword(password);
      if (!isValid) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }

      const otp = OTPService.generate();
      admin.otp = { code: otp, expiresAt: OTPService.expiryDate() };
      await admin.save();

      await OTPService.send(admin.phoneNumber, otp, 'admin login');

      return res.status(200).json({
        success: true,
        message: 'Password verified. OTP sent.',
        data: {
          email: admin.email,
          phoneNumber: admin.phoneNumber.replace(/(\d{2})\d+(\d{2})/, '$1*****$2')
        }
      });
    } catch (err) {
      console.error('Admin login error:', err);
      return res.status(500).json({
        success: false,
        message: 'Admin login failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== ADMIN VERIFY OTP ====================
export const adminVerifyOTP = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('otp')
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
    .isNumeric().withMessage('OTP must be numeric'),
  validate,
  async (req, res) => {
    try {
      const { email, otp } = req.body;

      const admin = await Admin.findOne({ email });
      if (!admin) {
        return res.status(404).json({
          success: false,
          message: 'Admin not found'
        });
      }

      const result = OTPService.validate(admin.otp, otp);
      if (!result.valid) {
        return res.status(400).json({
          success: false,
          message: result.message
        });
      }

      admin.otp = undefined;
      admin.lastLogin = new Date();
      await admin.save();

      const token = TokenService.getToken(admin);

      return res.status(200).json({
        success: true,
        message: 'Admin login successful!',
        data: {
          admin: {
            id: admin._id,
            name: admin.name,
            email: admin.email,
            phoneNumber: admin.phoneNumber,
            role: admin.role
          }
        },
        token: token.token,
        expiresIn: token.expiresIn
      });
    } catch (err) {
      console.error('Admin verify OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'Admin OTP verification failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== SEND OTP ====================
export const sendOTP = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[1-9]\d{9,14}$/).withMessage('Invalid phone number format'),
  body('type')
    .optional()
    .isIn(['user', 'rider']).withMessage('Type must be user or rider'),
  validate,
  async (req, res) => {
    try {
      const { phoneNumber, type } = req.body;

      if (type === 'rider') {
        const [existingRider, existingUser] = await Promise.all([
          Rider.findOne({ phoneNumber }),
          User.findOne({ phoneNumber })
        ]);
        if (existingRider) {
          return res.status(400).json({
            success: false,
            message: 'A rider account already exists for this phone number'
          });
        }
        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: 'This phone number already belongs to a user account'
          });
        }

        const otp = OTPService.generate();
        await RiderRegistrationOtp.findOneAndUpdate(
          { phoneNumber },
          { otp: { code: otp, expiresAt: OTPService.expiryDate() } },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        await OTPService.send(phoneNumber, otp, 'registration');

        return res.status(200).json({
          success: true,
          message: 'OTP sent successfully.',
          data: {
            phoneNumber,
            role: 'rider',
            isNewUser: true,
            otp
          }
        });
      }

      let user = await User.findOne({ phoneNumber });

      const existingRider = await Rider.findOne({ phoneNumber });
      if (existingRider && (
        !user || existingRider.userId?.toString() !== user._id.toString()
      )) {
        return res.status(409).json({
          success: false,
          message: 'This phone number already belongs to a rider account'
        });
      }
      
      if (!user) {
        user = new User({
          phoneNumber,
          role: 'user'
        });
        await user.save();
      }

      const otp = OTPService.generate();
      user.otp = { code: otp, expiresAt: OTPService.expiryDate() };
      await user.save();

      await OTPService.send(phoneNumber, otp, 'registration');

      return res.status(200).json({
        success: true,
        message: 'OTP sent successfully.',
        data: {
          phoneNumber,
          isNewUser: !user.name,
          otp: otp
        }
      });
    } catch (err) {
      console.error('Send OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to send OTP',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== VERIFY OTP ====================
export const verifyOTP = [
  body('phoneNumber').trim().notEmpty().withMessage('Phone number is required'),
  body('otp')
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 4, max: 6 }).withMessage('OTP must be 4-6 digits')
    .isNumeric().withMessage('OTP must be numeric'),
  body('type')
    .optional()
    .isIn(['user', 'rider']).withMessage('Type must be user or rider'),
  validate,
  async (req, res) => {
    try {
      const { phoneNumber, otp, type } = req.body;

      if (type === 'rider') {
        const challenge = await RiderRegistrationOtp.findOne({ phoneNumber });
        const result = OTPService.validate(challenge?.otp, otp);
        if (!result.valid) {
          return res.status(400).json({
            success: false,
            message: result.message
          });
        }

        const tempToken = TokenService.generateRiderRegistrationToken(phoneNumber);
        await challenge.deleteOne();

        return res.status(200).json({
          success: true,
          message: 'Phone verified!',
          data: {
            tempToken,
            phoneNumber,
            role: 'rider',
            isProfileComplete: false
          }
        });
      }

      const user = await User.findOne({ phoneNumber });
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'Phone number not found.'
        });
      }

      const result = OTPService.validate(user.otp, otp);
      if (!result.valid) {
        return res.status(400).json({
          success: false,
          message: result.message
        });
      }

      user.isPhoneVerified = true;
      user.otp = undefined;
      await user.save();

      // ✅ Generate tempToken for registration
      const tempToken = TokenService.generateToken({
        _id: user._id,
        phoneNumber: user.phoneNumber,
        role: user.role
      });

      return res.status(200).json({
        success: true,
        message: 'Phone verified!',
        data: {
          tempToken,
          phoneNumber,
          role: user.role,
          isProfileComplete: user.isProfileComplete
        }
      });
    } catch (err) {
      console.error('Verify OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'OTP verification failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== RESEND OTP ====================
export const resendOTP = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[1-9]\d{9,14}$/).withMessage('Invalid phone number format'),
  body('type')
    .optional()
    .isIn(['user', 'rider']).withMessage('Type must be user or rider'),
  validate,
  async (req, res) => {
    try {
      const { phoneNumber, context = 'registration', type } = req.body;

      if (type === 'rider') {
        const challenge = await RiderRegistrationOtp.findOne({ phoneNumber });
        if (!challenge) {
          return res.status(404).json({
            success: false,
            message: 'Rider registration OTP not found'
          });
        }

        const otp = OTPService.generate();
        challenge.otp = {
          code: otp,
          expiresAt: OTPService.expiryDate()
        };
        await challenge.save();
        await OTPService.send(phoneNumber, otp, context);

        return res.status(200).json({
          success: true,
          message: 'OTP resent.',
          data: { phoneNumber, otp, role: 'rider' }
        });
      }

      const user = await User.findOne({ phoneNumber });
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'Phone number not found'
        });
      }

      const otp = OTPService.generate();
      user.otp = { code: otp, expiresAt: OTPService.expiryDate() };
      await user.save();

      await OTPService.send(phoneNumber, otp, context);

      return res.status(200).json({
        success: true,
        message: 'OTP resent.',
        data: {
          phoneNumber,
          otp: otp
        }
      });
    } catch (err) {
      console.error('Resend OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to resend OTP',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== REGISTER USER ====================
export const registerUser = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be 2-50 characters'),
  body('email')
    .optional()
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  validate,
  async (req, res) => {
    try {
      const { name, email } = req.body;
      const userId = req.user.id;

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      if (!user.isPhoneVerified) {
        return res.status(400).json({
          success: false,
          message: 'Phone not verified'
        });
      }
      if (user.isProfileComplete) {
        return res.status(400).json({
          success: false,
          message: 'Profile already completed'
        });
      }

      if (email) {
        const emailExists = await User.findOne({ email, _id: { $ne: userId } });
        if (emailExists) {
          return res.status(400).json({
            success: false,
            message: 'Email already in use'
          });
        }
      }

      user.name = name;
      user.email = email;
      user.role = 'user';
      user.isProfileComplete = true;
      await user.save();

      const token = TokenService.getToken(user);

      return res.status(201).json({
        success: true,
        message: 'Registration successful!',
        data: {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role
          }
        },
        token: token.token,
        expiresIn: token.expiresIn
      });
    } catch (err) {
      console.error('Register user error:', err);
      return res.status(500).json({
        success: false,
        message: 'Registration failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];


export const registerRider = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[1-9]\d{9,14}$/).withMessage('Invalid phone number format'),
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('fullName').trim().notEmpty().withMessage('Full name is required'),
  body('dateOfBirth')
    .notEmpty().withMessage('Date of birth is required')
    .isISO8601().withMessage('Invalid date format'),
  body('aadhaarNumber')
    .notEmpty().withMessage('Aadhaar number is required')
    .matches(/^\d{12}$/).withMessage('Aadhaar must be 12 digits'),
  body('panNumber')
    .notEmpty().withMessage('PAN number is required')
    .matches(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/).withMessage('Invalid PAN format'),
  body('dlNumber').notEmpty().withMessage('Driving license number is required'),
  body('dlExpiry')
    .notEmpty().withMessage('License expiry date is required')
    .isISO8601().withMessage('Invalid date format'),
  body('vehicleType')
    .isIn(['bike', 'auto', 'car']).withMessage('Vehicle type must be bike, auto, or car'),
  body('vehicleNumber').notEmpty().withMessage('Vehicle number is required'),
  body('vehicleModel').notEmpty().withMessage('Vehicle model is required'),
  body('vehicleYear')
    .isInt({ min: 2000, max: new Date().getFullYear() + 1 })
    .withMessage('Invalid vehicle year'),
  validate,
  authenticateRiderRegistration,
  async (req, res) => {
    try {
      const {
        phoneNumber,
        name, email,
        fullName, dateOfBirth, gender,
        aadhaarNumber, panNumber,
        dlNumber, dlExpiry,
        vehicleType, vehicleNumber, vehicleModel, vehicleYear, vehicleColor,
        bankAccountNumber, ifscCode, accountHolderName, bankName,
        address
      } = req.body;

      const [existingRider, existingUser] = await Promise.all([
        Rider.findOne({ phoneNumber }),
        User.findOne({ phoneNumber })
      ]);
      const legacyRider = existingUser
        ? await Rider.findOne({ userId: existingUser._id })
        : null;

      if (existingRider || legacyRider) {
        return res.status(400).json({
          success: false,
          message: 'A rider account already exists for this phone number'
        });
      }
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: 'This phone number already belongs to a user account'
        });
      }

      // ✅ Check unique fields
      const checks = await Promise.all([
        Rider.findOne({ 'aadhaar.number': aadhaarNumber }),
        Rider.findOne({ 'pan.number': panNumber }),
        Rider.findOne({ 'drivingLicense.number': dlNumber }),
        Rider.findOne({ 'vehicle.number': vehicleNumber })
      ]);

      if (checks[0]) {
        return res.status(400).json({
          success: false,
          message: 'Aadhaar already registered'
        });
      }
      if (checks[1]) {
        return res.status(400).json({
          success: false,
          message: 'PAN already registered'
        });
      }
      if (checks[2]) {
        return res.status(400).json({
          success: false,
          message: 'Driving license already registered'
        });
      }
      if (checks[3]) {
        return res.status(400).json({
          success: false,
          message: 'Vehicle already registered'
        });
      }

      if (email) {
        const emailExists = await Rider.findOne({ email });
        if (emailExists) {
          return res.status(400).json({
            success: false,
            message: 'Email already in use'
          });
        }
      }

      // Rider-only registrations use Rider as their account and profile.
      const rider = new Rider({
        phoneNumber,
        name,
        email,
        role: 'rider',
        isPhoneVerified: true,
        isProfileComplete: true,
        fullName,
        dateOfBirth,
        gender,
        address,
        aadhaar: { number: aadhaarNumber },
        pan: { number: panNumber },
        drivingLicense: { number: dlNumber, expiryDate: dlExpiry },
        vehicle: {
          type: vehicleType,
          number: vehicleNumber,
          model: vehicleModel,
          year: vehicleYear,
          color: vehicleColor
        },
        bank: { accountNumber: bankAccountNumber, ifscCode, accountHolderName, bankName },
        verificationStatus: 'pending',
        isApproved: false,
        isOnline: false
      });

      await rider.save();

      const token = TokenService.getRiderToken(rider);

      return res.status(201).json({
        success: true,
        message: 'Rider registration successful!',
        data: {
          user: {
            id: rider._id,
            name: rider.name,
            email: rider.email,
            phoneNumber: rider.phoneNumber,
            role: rider.role
          },
          rider: {
            id: rider._id,
            name: rider.name,
            email: rider.email,
            phoneNumber: rider.phoneNumber,
            role: rider.role,
            verificationStatus: rider.verificationStatus
          }
        },
        token: token.token,
        expiresIn: token.expiresIn
      });
    } catch (err) {
      console.error('Register rider error:', err);
      return res.status(500).json({
        success: false,
        message: 'Rider registration failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== LOGIN - SEND OTP ====================
const resolveLoginAccount = async (phoneNumber, requestedRole) => {
  if (requestedRole === 'user') {
    const user = await User.findOne({ phoneNumber, isProfileComplete: true });
    if (!user) return null;

    return {
      role: 'user',
      account: user,
      rider: await Rider.findOne({ userId: user._id })
    };
  }

  if (requestedRole === 'rider') {
    const rider = await Rider.findOne({
      phoneNumber,
      isProfileComplete: true
    }).select('+otp');
    if (rider) {
      return { role: 'rider', account: rider, rider };
    }

    const user = await User.findOne({ phoneNumber, isProfileComplete: true });
    if (!user) return null;

    const legacyRider = await Rider.findOne({ userId: user._id });
    return legacyRider
      ? { role: 'rider', account: user, rider: legacyRider }
      : null;
  }

  const [user, rider] = await Promise.all([
    User.findOne({ phoneNumber, isProfileComplete: true }),
    Rider.findOne({ phoneNumber, isProfileComplete: true }).select('+otp')
  ]);

  if (user && rider && rider.userId?.toString() !== user._id.toString()) {
    return { ambiguous: true };
  }
  if (rider && !user) {
    return { role: 'rider', account: rider, rider };
  }
  if (user) {
    return {
      role: 'user',
      account: user,
      rider: await Rider.findOne({ userId: user._id })
    };
  }
  return null;
};

export const loginSendOTP = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .matches(/^\+?[1-9]\d{9,14}$/).withMessage('Invalid phone number format'),
  body('role')
    .optional()
    .isIn(['user', 'rider']).withMessage('Role must be user or rider'),
  validate,
  async (req, res) => {
    try {
      const { phoneNumber, role } = req.body;
      const loginAccount = await resolveLoginAccount(phoneNumber, role);

      if (loginAccount?.ambiguous) {
        return res.status(400).json({
          success: false,
          message: 'Role is required because a user and rider account share this phone number'
        });
      }
      if (!loginAccount) {
        return res.status(404).json({
          success: false,
          message: role === 'rider'
            ? 'Rider account not found. Please register first.'
            : 'Account not found. Please register first.'
        });
      }
      if (!loginAccount.account.isActive) {
        return res.status(403).json({
          success: false,
          message: 'Account deactivated.'
        });
      }

      const otp = OTPService.generate();
      loginAccount.account.otp = {
        code: otp,
        expiresAt: OTPService.expiryDate()
      };
      await loginAccount.account.save();

      await OTPService.send(phoneNumber, otp, 'login');

      return res.status(200).json({
        success: true,
        message: 'OTP sent for login.',
        data: {
          phoneNumber,
          role: loginAccount.role,
          otp: otp
        }
      });
    } catch (err) {
      console.error('Login send OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to send login OTP',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== LOGIN - VERIFY OTP ====================
// export const loginVerifyOTP = [
//   body('phoneNumber').trim().notEmpty().withMessage('Phone number is required'),
//   body('otp')
//     .notEmpty().withMessage('OTP is required')
//     .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
//     .isNumeric().withMessage('OTP must be numeric'),
//   validate,
//   async (req, res) => {
//     try {
//       const { phoneNumber, otp } = req.body;

//       const user = await User.findOne({ phoneNumber });
//       if (!user) {
//         return res.status(404).json({
//           success: false,
//           message: 'User not found'
//         });
//       }

//       const result = OTPService.validate(user.otp, otp);
//       if (!result.valid) {
//         return res.status(400).json({
//           success: false,
//           message: result.message
//         });
//       }

//       user.otp = undefined;
//       await user.save();

//       let extraData = {};

//       if (user.role === 'rider') {
//         const rider = await Rider.findOne({ userId: user._id });
//         if (!rider) {
//           return res.status(404).json({
//             success: false,
//             message: 'Rider profile not found'
//           });
//         }
//         user.riderId = rider._id;
//         extraData = {
//           rider: {
//             id: rider._id,
//             verificationStatus: rider.verificationStatus,
//             isApproved: rider.isApproved,
//             isOnline: rider.isOnline
//           }
//         };
//       }

//       const token = TokenService.getToken(user);

//       return res.status(200).json({
//         success: true,
//         message: 'Login successful!',
//         data: {
//           user: {
//             id: user._id,
//             name: user.name,
//             email: user.email,
//             phoneNumber: user.phoneNumber,
//             role: user.role
//           },
//           ...extraData
//         },
//         token: token.token,
//         expiresIn: token.expiresIn
//       });
//     } catch (err) {
//       console.error('Login verify OTP error:', err);
//       return res.status(500).json({
//         success: false,
//         message: 'Login failed',
//         ...(process.env.NODE_ENV === 'development' && { error: err.message })
//       });
//     }
//   }
// ];

// ==================== LOGIN - VERIFY OTP ====================
export const loginVerifyOTP = [
  body('phoneNumber').trim().notEmpty().withMessage('Phone number is required'),
  body('otp')
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
    .isNumeric().withMessage('OTP must be numeric'),
  body('role')
    .optional()
    .isIn(['user', 'rider']).withMessage('Role must be user or rider'),
  validate,
  async (req, res) => {
    try {
      const { phoneNumber, otp, role } = req.body;
      const loginAccount = await resolveLoginAccount(phoneNumber, role);

      if (loginAccount?.ambiguous) {
        return res.status(400).json({
          success: false,
          message: 'Role is required because a user and rider account share this phone number'
        });
      }
      if (!loginAccount) {
        return res.status(404).json({
          success: false,
          message: role === 'rider' ? 'Rider account not found' : 'Account not found'
        });
      }

      if (!loginAccount.account.isActive) {
        return res.status(403).json({
          success: false,
          message: 'Account deactivated.'
        });
      }

      const result = OTPService.validate(loginAccount.account.otp, otp);
      if (!result.valid) {
        return res.status(400).json({
          success: false,
          message: result.message
        });
      }

      loginAccount.account.otp = undefined;
      await loginAccount.account.save();

      if (loginAccount.role === 'rider') {
        const rider = loginAccount.rider;
        const token = TokenService.getRiderToken(rider);

        return res.status(200).json({
          success: true,
          message: 'Login successful!',
          data: {
            user: {
              id: rider._id,
              name: rider.name || rider.fullName || loginAccount.account.name,
              email: rider.email || loginAccount.account.email,
              phoneNumber: rider.phoneNumber || loginAccount.account.phoneNumber,
              role: 'rider'
            },
            rider: {
              id: rider._id,
              name: rider.name || rider.fullName || loginAccount.account.name,
              email: rider.email || loginAccount.account.email,
              phoneNumber: rider.phoneNumber || loginAccount.account.phoneNumber,
              role: 'rider',
              verificationStatus: rider.verificationStatus,
              isApproved: rider.isApproved,
              isOnline: rider.isOnline
            }
          },
          token: token.token,
          expiresIn: token.expiresIn
        });
      }

      const user = loginAccount.account;
      const token = TokenService.getToken(user);

      return res.status(200).json({
        success: true,
        message: 'Login successful!',
        data: {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role
          },
          ...(loginAccount.rider && {
            rider: {
              id: loginAccount.rider._id,
              verificationStatus: loginAccount.rider.verificationStatus,
              isApproved: loginAccount.rider.isApproved,
              isOnline: loginAccount.rider.isOnline
            }
          })
        },
        token: token.token,
        expiresIn: token.expiresIn
      });
    } catch (err) {
      console.error('Login verify OTP error:', err);
      return res.status(500).json({
        success: false,
        message: 'Login failed',
        ...(process.env.NODE_ENV === 'development' && { error: err.message })
      });
    }
  }
];

// ==================== LOGOUT ====================
export const logout = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (err) {
    console.error('Logout error:', err);
    return res.status(500).json({
      success: false,
      message: 'Logout failed',
      ...(process.env.NODE_ENV === 'development' && { error: err.message })
    });
  }
};