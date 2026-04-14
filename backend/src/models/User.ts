import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  username: string;
  password: string;
  createdAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email:    { type: String, required: true, unique: true, trim: true, lowercase: true },
    username: { type: String, required: true, trim: true },
    password: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const User = mongoose.model<IUser>('User', userSchema);
