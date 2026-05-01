import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { AppDataSource } from '../config/database';
import { Announcement } from '../models/Announcement';
import { UserAnnouncement } from '../models/UserAnnouncement';
import { logger } from '../config/logger';

const router = Router();

router.use(authenticate);

/**
 * GET /api/announcements
 * Get all active announcements with unread count for current user
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);
    const userAnnouncementRepo = AppDataSource.getRepository(UserAnnouncement);

    // Get all active announcements
    const announcements = await announcementRepo.find({
      where: { isActive: true },
      order: { order: 'DESC', publishedAt: 'DESC' },
      take: 20, // Last 20 announcements
    });

    // Get user's read announcements
    const readAnnouncements = await userAnnouncementRepo.find({
      where: { user: { id: req.userId! } },
      relations: ['announcement'],
    });

    const readIds = new Set(readAnnouncements.map(ua => ua.announcement.id));

    // Mark which announcements are unread
    const announcementsWithReadStatus = announcements.map(announcement => ({
      ...announcement,
      isRead: readIds.has(announcement.id),
    }));

    // Count unread
    const unreadCount = announcementsWithReadStatus.filter(a => !a.isRead).length;

    res.json({
      announcements: announcementsWithReadStatus,
      unreadCount,
    });
  } catch (error: any) {
    logger.error('Get announcements error', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

/**
 * POST /api/announcements/:id/mark-read
 * Mark an announcement as read
 */
router.post('/:id/mark-read', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userAnnouncementRepo = AppDataSource.getRepository(UserAnnouncement);
    const announcementRepo = AppDataSource.getRepository(Announcement);

    // Check if announcement exists
    const announcement = await announcementRepo.findOne({ where: { id } });
    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    // Check if already marked as read
    const existing = await userAnnouncementRepo.findOne({
      where: {
        user: { id: req.userId! },
        announcement: { id },
      },
    });

    if (existing) {
      return res.json({ success: true, message: 'Already marked as read' });
    }

    // Create read record
    const userAnnouncement = userAnnouncementRepo.create({
      user: { id: req.userId! },
      announcement: { id },
    });

    await userAnnouncementRepo.save(userAnnouncement);

    return res.json({ success: true, message: 'Marked as read' });
  } catch (error: any) {
    logger.error('Mark announcement as read error', { error: error.message });
    return res.status(500).json({ error: 'Failed to mark as read' });
  }
});

/**
 * POST /api/announcements/mark-all-read
 * Mark all announcements as read
 */
router.post('/mark-all-read', async (req: AuthRequest, res: Response) => {
  try {
    const announcementRepo = AppDataSource.getRepository(Announcement);
    const userAnnouncementRepo = AppDataSource.getRepository(UserAnnouncement);

    // Get all active announcements
    const announcements = await announcementRepo.find({
      where: { isActive: true },
    });

    // Get already read
    const readAnnouncements = await userAnnouncementRepo.find({
      where: { user: { id: req.userId! } },
      relations: ['announcement'],
    });

    const readIds = new Set(readAnnouncements.map(ua => ua.announcement.id));

    // Create read records for unread announcements
    const toCreate = announcements
      .filter(a => !readIds.has(a.id))
      .map(announcement => userAnnouncementRepo.create({
        user: { id: req.userId! },
        announcement: { id: announcement.id },
      }));

    if (toCreate.length > 0) {
      await userAnnouncementRepo.save(toCreate);
    }

    res.json({ success: true, message: `Marked ${toCreate.length} announcements as read` });
  } catch (error: any) {
    logger.error('Mark all announcements as read error', { error: error.message });
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

export default router;

