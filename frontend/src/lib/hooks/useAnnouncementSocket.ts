import { useEffect } from 'react';
import { wsClient } from '@/lib/websocket';
import { Announcement } from '@/lib/api/announcements';

export function useAnnouncementSocket(onNewAnnouncement: (announcement: Announcement) => void) {
  useEffect(() => {
    const handler = (data: { announcement: Announcement }) => {
      onNewAnnouncement(data.announcement);
    };

    wsClient.on('announcement:new', handler);
    wsClient.on('announcement:updated', handler);

    return () => {
      wsClient.off('announcement:new', handler);
      wsClient.off('announcement:updated', handler);
    };
  }, [onNewAnnouncement]);
}
