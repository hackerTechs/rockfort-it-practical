import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { Role, ROLES } from '@rockfort/shared';
import { basePlugin } from '../../common/mongoose/plugins';

const userSchema = new Schema({
  // null only for SUPER_ADMIN (platform-level, not owned by any org)
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, default: Role.SITE_ENGINEER },
  isActive: { type: Boolean, default: true },
  // bumped on logout / password change to invalidate outstanding refresh tokens
  tokenVersion: { type: Number, default: 0 },
});

// Email unique per organization (two orgs may each have admin@acme.com).
userSchema.index({ organizationId: 1, email: 1 }, { unique: true });

userSchema.plugin(basePlugin);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', userSchema);
