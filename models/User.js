const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    // optional health profile, used to personalise AI answers
    profile: {
      age: Number,
      gender: String,
      allergies: String,
      conditions: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
