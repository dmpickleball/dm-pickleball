import { google } from 'googleapis';
import { handleAsiaTrip } from '../lib/asia-trip.mjs';

export default async function handler(req, res) {
  const allowed = (process.env.ASIA_2027_ALLOWED_EMAILS || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  const action = typeof req.query?.action === 'string' ? req.query.action : '';
  return handleAsiaTrip(req, res, action, allowed, new google.auth.OAuth2());
}
