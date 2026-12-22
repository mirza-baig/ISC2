import type { NextApiRequest, NextApiResponse } from 'next';

import { clientIp, hashedUserIdFromIp } from 'utils/analyticsUserId';

export default function handler(req: NextApiRequest, res: NextApiResponse): void {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).end();
    return;
  }

  const userId = hashedUserIdFromIp(
    clientIp(req.headers['x-forwarded-for'], req.socket.remoteAddress)
  );

  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ user_id: userId });
}
