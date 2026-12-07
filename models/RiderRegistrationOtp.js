import mongoose from 'mongoose';

const riderRegistrationOtpSchema = new mongoose.Schema(
  {
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    otp: {
      code: {
        type: String,
        required: true
      },
      expiresAt: {
        type: Date,
        required: true
      }
    }
  },
  { timestamps: true }
);

riderRegistrationOtpSchema.index(
  { 'otp.expiresAt': 1 },
  { expireAfterSeconds: 0 }
);

export default mongoose.model('RiderRegistrationOtp', riderRegistrationOtpSchema);
