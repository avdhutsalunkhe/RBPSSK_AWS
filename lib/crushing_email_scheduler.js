/**
 * Automated Daily Crushing Email Notification Scheduler
 * Runs independently in the background, timezone-aware, with idempotency protection.
 */

const emailService = require('./crushing_email_service');

let schedulerInterval = null;
let lastTriggeredDate = null;

function getCurrentTimeInTimezone(timeZone = 'Asia/Kolkata') {
  const now = new Date();
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return {
    time: timeFormatter.format(now), // "08:00"
    date: dateFormatter.format(now)  // "2026-10-31"
  };
}

async function checkAndTriggerDailyEmail() {
  try {
    const config = await emailService.getFactoryConfig();
    if (!config.daily_email_enabled) {
      return;
    }

    const timeZone = config.timezone || 'Asia/Kolkata';
    const { time: currentTime, date: currentDate } = getCurrentTimeInTimezone(timeZone);
    let configuredTime = (config.daily_email_time || process.env.DAILY_EMAIL_TIME || '08:00').trim();

    // Standardize configured time format (handle 12h AM/PM or single digit hour like 8:30)
    if (/am|pm/i.test(configuredTime)) {
      const match = configuredTime.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
      if (match) {
        let h = parseInt(match[1], 10);
        const m = match[2];
        const isPm = match[3].toLowerCase() === 'pm';
        if (isPm && h < 12) h += 12;
        if (!isPm && h === 12) h = 0;
        configuredTime = `${String(h).padStart(2, '0')}:${m}`;
      }
    } else if (/^\d:\d{2}$/.test(configuredTime)) {
      configuredTime = '0' + configuredTime;
    }

    // Check if current minute matches configured time
    if (currentTime === configuredTime) {
      // Prevent running multiple times within the same day
      if (lastTriggeredDate === currentDate) {
        return;
      }

      console.log(`[EMAIL_SCHEDULER] Triggering automated daily crushing report dispatch for date: ${currentDate} at ${currentTime} (${timeZone})`);
      lastTriggeredDate = currentDate;

      const result = await emailService.dispatchDailyReportToAllRecipients({
        targetDate: null, // Dynamically resolves to yesterday (or latest verified data date)
        triggerType: 'automated',
        initiatedBy: 'system-scheduler',
        forceResend: false
      });

      console.log(`[EMAIL_SCHEDULER] Dispatch complete:`, result);
    }
  } catch (err) {
    console.error('[EMAIL_SCHEDULER] Error in daily scheduler cycle:', err);
  }
}

function startScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
  }

  console.log('[EMAIL_SCHEDULER] Starting automated daily crushing email scheduler (60s tick)...');
  emailService.getFactoryConfig().then(cfg => {
    const target = cfg.daily_email_time || process.env.DAILY_EMAIL_TIME || '08:00';
    const tz = cfg.timezone || 'Asia/Kolkata';
    console.log(`[EMAIL_SCHEDULER] Active schedule: ${target} (${tz}) | Enabled: ${cfg.daily_email_enabled}`);
  }).catch(() => {});

  // Run check every 60 seconds
  schedulerInterval = setInterval(checkAndTriggerDailyEmail, 60 * 1000);
}

function stopScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[EMAIL_SCHEDULER] Automated scheduler stopped.');
  }
}

module.exports = {
  startScheduler,
  stopScheduler,
  checkAndTriggerDailyEmail
};
