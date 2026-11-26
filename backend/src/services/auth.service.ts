import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { getPlatformSettings, User } from '../models/index.js';
import { AppError, conflict, notFound, unauthorized } from '../utils/errors.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './token.service.js';
import { removeFiles, requireStorage } from './storage.service.js';

export const hashPassword = (plain: string) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);

function issueTokens(user: { _id: unknown; tokenVersion?: number | null }) {
  const id = String(user._id);
  const tv = user.tokenVersion ?? 0;
  return { accessToken: signAccessToken(id, tv), refreshToken: signRefreshToken(id, tv) };
}

export async function register(input: { name: string; email: string; password: string }) {
  const settings = await getPlatformSettings();
  if (!settings?.allowRegistration) throw new AppError(403, 'REGISTRATION_DISABLED', 'New registrations are currently disabled');
  if (await User.exists({ email: input.email })) throw conflict('An account with this email already exists');
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: settings.defaultUserRole ?? 'member',
    lastLoginAt: new Date(),
  });
  return { user, ...issueTokens({ _id: user._id, tokenVersion: 0 }) };
}

// A real hash used to equalise timing when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('projecttemplate-timing-equaliser', env.BCRYPT_ROUNDS);

export async function login(input: { email: string; password: string }) {
  const user = await User.findOne({ email: input.email }).select('+passwordHash +tokenVersion');
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled. Contact an administrator.');
  user.lastLoginAt = new Date();
  await user.save();
  return { user, ...issueTokens(user) };
}

export async function refresh(refreshToken: string | undefined) {
  if (!refreshToken) throw unauthorized('No active session');
  const payload = verifyRefreshToken(refreshToken);
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || user.tokenVersion !== payload.tv) throw unauthorized('Session is no longer valid');
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled');
  return { user, ...issueTokens(user) };
}

export async function getMe(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User');
  return user;
}

export async function updateProfile(userId: string, input: { name?: string; jobTitle?: string; bio?: string }) {
  const user = await User.findByIdAndUpdate(userId, { $set: input }, { returnDocument: 'after', runValidators: true });
  if (!user) throw notFound('User');
  return user;
}

export async function changePassword(userId: string, input: { currentPassword: string; newPassword: string }) {
  const user = await User.findById(userId).select('+passwordHash +tokenVersion');
  if (!user) throw notFound('User');
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect', [
      { path: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }
  user.passwordHash = await hashPassword(input.newPassword);
  // Invalidate every other session; the caller receives fresh tokens.
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();
  return { user, ...issueTokens(user) };
}

export async function updateAvatar(userId: string, file: Express.Multer.File) {
  const storage = requireStorage();
  const user = await User.findById(userId);
  if (!user) throw notFound('User');
  const stored = await storage.upload(file.buffer, { folder: 'avatars', resourceType: 'image', filename: file.originalname });
  const old = user.avatar?.publicId;
  user.avatar = { url: stored.url, publicId: stored.publicId };
  await user.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  return user;
}

export async function removeAvatar(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User');
  const old = user.avatar?.publicId;
  user.set('avatar', undefined);
  await user.save();
  if (old) await removeFiles([{ publicId: old, resourceType: 'image' }]);
  return user;
}
