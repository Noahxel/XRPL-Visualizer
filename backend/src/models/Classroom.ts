import mongoose, { Document, Schema } from 'mongoose';

export interface IClassroomMember {
  userId: mongoose.Types.ObjectId;
  joinedAt: Date;
}

export interface IClassroom extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  ownerId: mongoose.Types.ObjectId;
  members: IClassroomMember[];
  createdAt: Date;
}

const classroomSchema = new Schema<IClassroom>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Classroom = mongoose.model<IClassroom>('Classroom', classroomSchema);
