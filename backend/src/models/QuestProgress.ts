import mongoose, { Document, Schema } from 'mongoose';

export interface IQuestProgress extends Document {
  userId: mongoose.Types.ObjectId;
  questIndex: number;
  completed: boolean;
  completedAt?: Date;
}

const questProgressSchema = new Schema<IQuestProgress>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  questIndex: { type: Number, required: true },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date },
});

questProgressSchema.index({ userId: 1, questIndex: 1 }, { unique: true });

export const QuestProgress = mongoose.model<IQuestProgress>('QuestProgress', questProgressSchema);
