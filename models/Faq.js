import mongoose from 'mongoose';

const faqSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, 'Question is required'],
      trim: true,
      maxlength: [300, 'Question cannot exceed 300 characters']
    },
    answer: {
      type: String,
      required: [true, 'Answer is required'],
      trim: true,
      maxlength: [2000, 'Answer cannot exceed 2000 characters']
    }
  },
  { _id: true }
);

const FaqSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'FAQ name is required'],
      trim: true,
      unique: true,
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    faqs: {
      type: [faqSchema],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

// Optional: helpful index for active lookups
FaqSchema.index({ isActive: 1 });

export default mongoose.model('Faq', FaqSchema);