/** Thank-you copy for owners who already started a trial. Do not send from this module. */
export const TRIAL_THANK_YOU_EMAIL = {
  from: 'ScanPerks <hello@scan-perks.com>',
  subject: 'Thank you — 30 extra days on your trial',
  body: [
    'Thank you for starting a Scan Perks trial.',
    '',
    'I added 30 extra days to your trial.',
    '',
    '— Bekim',
  ].join('\n'),
} as const;
