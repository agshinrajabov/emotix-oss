import type { User as UserModel } from '../models/User';

declare global {
  namespace Express {
    // Override Express.User to match our User model
    // This allows Passport to work with our custom User type
    // eslint-disable-next-line @typescript-eslint/no-empty-interface
    interface User extends UserModel {}
  }
}

export {};

