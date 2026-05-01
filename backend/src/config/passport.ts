import passport from 'passport';
import { Strategy as GoogleStrategy, Profile, VerifyCallback } from 'passport-google-oauth20';
import { AppDataSource } from './database';
import { User } from '../models/User';
import { config } from './env';
import { logger } from './logger';
import { onboardingDripService } from '../services/OnboardingDripService';

/**
 * Google OAuth 2.0 Strategy Configuration
 */
export const configurePassport = (): void => {
  logger.info('🔐 Configuring Passport for Google OAuth...', {
    clientId: config.google.clientId ? '✅ Present' : '❌ Missing',
    clientSecret: config.google.clientSecret ? '✅ Present' : '❌ Missing',
    callbackUrl: config.google.callbackUrl,
  });

  // Serialize user for session (not used in JWT auth, but required by passport)
  passport.serializeUser((user: any, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id: string, done) => {
    try {
      const userRepository = AppDataSource.getRepository(User);
      const user = await userRepository.findOne({ where: { id } });
      done(null, user);
    } catch (error) {
      done(error, null);
    }
  });

  // Google OAuth Strategy
  passport.use(
    new GoogleStrategy(
      {
        clientID: config.google.clientId,
        clientSecret: config.google.clientSecret,
        callbackURL: config.google.callbackUrl,
        scope: ['profile', 'email'],
      },
      async (
        _accessToken: string,
        _refreshToken: string,
        profile: Profile,
        done: VerifyCallback
      ) => {
        try {
          const userRepository = AppDataSource.getRepository(User);

          // Extract email from Google profile
          const email = profile.emails?.[0]?.value;
          if (!email) {
            return done(new Error('No email found in Google profile'), undefined);
          }

          // Check if user already exists
          let user = await userRepository.findOne({ where: { email } });

          if (user) {
            // ✅ User exists - update Google profile info if needed
            let updated = false;

            if (!user.googleId) {
              user.googleId = profile.id;
              updated = true;
            }

            if (!user.avatar && profile.photos?.[0]?.value) {
              user.avatar = profile.photos[0].value;
              updated = true;
            }

            if (!user.emailVerified) {
              user.emailVerified = true;
              updated = true;
            }

            if (updated) {
              await userRepository.save(user);
              logger.info('✅ Updated existing user with Google OAuth', {
                userId: user.id,
                email: user.email,
              });
            }
          } else {
            // ✅ New user - create account
            const displayName = profile.displayName || email.split('@')[0];
            
            user = userRepository.create({
              email,
              name: displayName,
              googleId: profile.id,
              avatar: profile.photos?.[0]?.value || undefined,
              emailVerified: true, // Google accounts are pre-verified
              verificationToken: null,
              verificationTokenExpiry: null,
            });

            await userRepository.save(user);

            logger.info('✅ Created new user via Google OAuth', {
              userId: user.id,
              email: user.email,
              name: user.name,
            });

            // Onboarding drip Day 0 — DISABLED (0% open rate)
            // onboardingDripService.sendImmediateWelcomeDrip(user).catch(() => {});
          }

          return done(null, user);
        } catch (error) {
          logger.error('❌ Google OAuth error', {
            error: error instanceof Error ? error.message : 'Unknown',
            stack: error instanceof Error ? error.stack : undefined,
          });
          return done(error as Error, undefined);
        }
      }
    )
  );

  logger.info('✅ Passport Google OAuth strategy configured successfully');
};

