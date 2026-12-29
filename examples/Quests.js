'use strict';

/*
WARNING:
Automating Discord Quest enrollment or completion violates Discord's Terms of Service
and may result in account action (including quest enrollment blocks or suspension).
Use strictly for educational or authorized testing purposes.
*/

const { Client } = require('../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // Fetch all active quests for the current user
  await client.quests.fetch();

  console.log('Quest summary:', client.quests.summary());
  console.log('Enrollment blocked:', client.quests.isEnrollmentBlocked);

  const todo = client.quests.getValidToDo();
  console.log(`Valid quests to do: ${todo.size}`);

  const claimable = client.quests.getClaimable();
  console.log(`Claimable completed quests: ${claimable.size}`);

  if (client.quests.isEnrollmentBlocked) {
    console.log('Enrollment is currently blocked until:', client.quests.enrollmentBlockedUntil?.toISOString());
    return;
  }

  const quest = todo.first();
  if (!quest) {
    console.log('No quests available to complete.');
    return;
  }

  // Enroll explicitly (optional; complete() also enrolls automatically if not enrolled)
  if (!quest.isEnrolled) {
    await client.quests.enroll(quest);
    console.log(`Enrolled in quest: ${quest.name ?? quest.id}`);
  }

  // Supported task types in complete():
  // WATCH_VIDEO, WATCH_VIDEO_ON_MOBILE, PLAY_ON_DESKTOP, PLAY_ON_XBOX,
  // PLAY_ON_PLAYSTATION, PLAY_ACTIVITY, ACHIEVEMENT_IN_ACTIVITY.
  // STREAM_ON_DESKTOP, PLAY_ON_DESKTOP_V2, and ACHIEVEMENT_IN_GAME are not supported in Node.js.
  // Note: claimReward() does not perform any CAPTCHA solving.
  // Support cancelling completion via AbortController
  const controller = new AbortController();
  process.once('SIGINT', () => controller.abort());

  try {
    await client.quests.complete(quest, {
      signal: controller.signal,
      onProgress: ({ taskType, current, target, completed }) => {
        console.log(`[${taskType}] ${current}/${target} (completed=${completed})`);
      },
    });
    console.log(`Finished quest: ${quest.name ?? quest.id}`);
  } catch (err) {
    console.error('Quest completion stopped or failed:', err.code ?? err.message);
  }
});

client.login('token');
