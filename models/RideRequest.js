import mongoose from 'mongoose';

const rideRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      default: null
    },
    pickup: {
      address: { type: String, required: true },
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true }
    },
    dropoff: {
      address: { type: String, required: true },
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true }
    },
    distance: { type: Number, required: true },
    fare: { type: Number, required: true },
    vehicleType: {
      type: String,
      enum: ['bike', 'auto', 'car', 'car_premium', 'parcel'],
      default: 'bike'
    },
    ladyCaptain: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['searching', 'accepted', 'cancelled', 'expired'],
      default: 'searching'
    },
    rejectedRiders: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider'
    }],
    requestedAt: { type: Date, default: Date.now },
    acceptedAt: Date,
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 100 * 1000)
    }
  },
  { timestamps: true }
);

export default mongoose.model('RideRequest', rideRequestSchema);
