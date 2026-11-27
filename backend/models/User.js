import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters.']
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email cannot exceed 254 characters.'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.']
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [8, 'Password must be at least 8 characters.'],
      validate: {
        validator: (value) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
        message: 'Password cannot exceed 72 UTF-8 bytes.'
      },
      select: false
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user'
    }
  },
  { timestamps: true }
);

async function encryptPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('Password must be a non-empty string.');
  }

  return bcrypt.hash(password, 12);
}

userSchema.pre('save', async function hashModifiedPassword() {
  if (!this.isModified('password')) return;
  this.password = await encryptPassword(this.password);
});

// Query updates bypass save middleware, so hash password assignments there too.
async function hashPasswordInUpdate() {
  const update = this.getUpdate();
  if (!update) return;

  if (Array.isArray(update)) {
    throw new Error('Update pipelines are not supported for user records.');
  }

  for (const [operator, values] of Object.entries(update)) {
    if (operator.startsWith('$')) {
      if (!values || typeof values !== 'object' || Array.isArray(values)) continue;

      for (const [path, value] of Object.entries(values)) {
        if (path === 'password') {
          if (operator !== '$set' && operator !== '$setOnInsert') {
            throw new Error('Password can only be changed using a set operation.');
          }
          values[path] = await encryptPassword(value);
        }
      }
    } else if (operator === 'password') {
      update.password = await encryptPassword(update.password);
    }
  }

  this.setUpdate(update);
}

for (const operation of ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne']) {
  userSchema.pre(operation, hashPasswordInUpdate);
}

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Defense-in-depth: strip password hash if a document is serialized directly to JSON.
userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.__v;
    return ret;
  }
});

const User = mongoose.model('User', userSchema);

export default User;
