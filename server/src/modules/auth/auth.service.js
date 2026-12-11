import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User, Session } from './auth.models.js';
import { AppError } from '../../shared/errors/AppError.js';

const invalidCredentials = () =>
  new AppError('Invalid email or password.', { statusCode: 401, code: 'INVALID_CREDENTIALS' });
const unauthorized = () =>
  new AppError('Please sign in to continue.', { statusCode: 401, code: 'UNAUTHENTICATED' });
const publicUser = (user) => ({ id: String(user._id), name: user.name, email: user.email });

export function createAuthService({ config, users = User, sessions = Session }) {
  async function createSession(user) {
    const seconds = config.SESSION_TTL_HOURS * 3600;
    const session = await sessions.create({
      userId: user._id,
      credentialVersion: user.credentialVersion ?? 0,
      expiresAt: new Date(Date.now() + seconds * 1000)
    });
    const token = jwt.sign({ sid: String(session._id) }, config.JWT_SECRET, {
      algorithm: 'HS256',
      subject: String(user._id),
      expiresIn: seconds
    });
    return { user: publicUser(user), token };
  }
  return {
    async register({ name, email, password }) {
      const passwordHash = await bcrypt.hash(password, 12);
      let user;
      try {
        user = await users.create({ name, email, passwordHash });
      } catch (error) {
        if (error.code === 11000)
          throw new AppError('An account with this email already exists.', {
            statusCode: 409,
            code: 'EMAIL_TAKEN'
          });
        throw error;
      }
      return createSession(user);
    },
    async login({ email, password }) {
      const user = await users.findOne({ email }).select('+passwordHash');
      // Always perform bcrypt work for unknown accounts to reduce timing differences.
      const valid = await bcrypt.compare(
        password,
        user?.passwordHash || '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6Ttx7kVwxh3h0jANACf5/97G1eXyK'
      );
      if (!user || !valid) throw invalidCredentials();
      return createSession(user);
    },
    async authenticate(token) {
      let claims;
      try {
        claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
      } catch {
        throw unauthorized();
      }
      if (
        typeof claims !== 'object' ||
        !claims.sub ||
        !claims.sid ||
        !/^[a-f\d]{24}$/i.test(claims.sid) ||
        !/^[a-f\d]{24}$/i.test(claims.sub)
      )
        throw unauthorized();
      const session = await sessions.findOne({
        _id: claims.sid,
        userId: claims.sub,
        expiresAt: { $gt: new Date() }
      });
      if (!session) throw unauthorized();
      const user = await users.findById(claims.sub);
      if (!user || (session.credentialVersion ?? 0) !== (user.credentialVersion ?? 0))
        throw unauthorized();
      return { user: publicUser(user), sessionId: claims.sid };
    },
    async logout(sessionId) {
      await sessions.deleteOne({ _id: sessionId });
    }
  };
}
