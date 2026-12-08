const env = require('../config/env');

// "YYYY-MM-DD" in the business timezone (fixed UTC offset) -> UTC Date boundaries.
const OFFSET_MS = env.tzOffsetMinutes * 60 * 1000;

const isDateStr = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s));

function dayStart(str) {
  if (!isDateStr(str)) throw new Error('Invalid date');
  return new Date(Date.parse(`${str}T00:00:00.000Z`) - OFFSET_MS);
}
function dayEnd(str) {
  if (!isDateStr(str)) throw new Error('Invalid date');
  return new Date(Date.parse(`${str}T23:59:59.999Z`) - OFFSET_MS);
}

// "YYYY-MM-DD" of "now + n days" as seen in the business timezone.
function localDateStr(offsetDays = 0, now = Date.now()) {
  return new Date(now + OFFSET_MS + offsetDays * 86400000).toISOString().slice(0, 10);
}

// "+05:30" style string for MongoDB $dateToString timezone option.
function tzString() {
  const m = env.tzOffsetMinutes;
  const sign = m >= 0 ? '+' : '-';
  const abs = Math.abs(m);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

module.exports = { dayStart, dayEnd, localDateStr, tzString, isDateStr };
