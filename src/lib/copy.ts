// Every word a reader receives by text lives here, so the editorial voice
// can be tuned in one place. Keep texts short: one SMS segment is 160
// characters, and links count.

export const BRAND = "Tonight";

/** The consent line shown next to the signup checkbox. Stored with each opt-in. */
export const CONSENT_TEXT =
  "Yes, text me Tonight: one dinner idea each weekday at 8am, plus cooking reminders on days I reply COOK. " +
  "Message frequency varies (up to about 10 messages on days I cook). Msg & data rates may apply. " +
  "Reply HELP for help, STOP to cancel at any time. Consent is not a condition of any purchase.";

export const copy = {
  welcome:
    "Tonight: you're in. Each weekday at 8am you'll get one dinner. Reply COOK to make it. " +
    "Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to cancel.",

  issue(opts: { weekday: string; title: string; dek: string; totalMinutes: number | null }) {
    const time = opts.totalMinutes ? ` (${opts.totalMinutes} min)` : "";
    return `TONIGHT · ${opts.weekday}\n\n${opts.title}\n${opts.dek}\n\nReply COOK to make it${time}.`;
  },

  askTime: "Good. What time do you want to eat? Reply with a time, like 6:30.",

  scheduled(opts: { dinner: string; startBy: string | null; tight: boolean; link: string }) {
    if (opts.tight) {
      return `Dinner at ${opts.dinner}. That's tight, so start now.\n\nOne step at a time: ${opts.link}`;
    }
    const start = opts.startBy ? ` Start cooking by ${opts.startBy}.` : "";
    return `Dinner at ${opts.dinner}.${start}\n\nOne step at a time: ${opts.link}`;
  },

  alreadyScheduled(opts: { dinner: string; link: string }) {
    return `You're set for ${opts.dinner}. To change it, reply a new time.\n\n${opts.link}`;
  },

  timePassed(clock: string) {
    return `${clock} has already passed today. Reply a later time, like 7:30.`;
  },

  noDish(next: string | null) {
    return next
      ? `No dish today. The next one lands at 8am on ${next}.`
      : "No dish today. We'll text you when the next one is ready.";
  },

  rated: {
    loved: "Noted: loved. We'll keep dishes like this coming.",
    fine: "Noted: fine. Thanks, that helps us choose what's next.",
    not_again: "Noted: not again. Thanks for telling us.",
  },

  fallback: "Reply COOK to make today's dish, a time like 6:30 to set dinner, or HELP for help.",

  notSignedUp(site: string) {
    return `This is Tonight, one weekday dinner by text. Sign up at ${site}`;
  },
};

/**
 * Twilio sends these itself (Messaging Service → Opt-Out Management, with
 * Advanced Opt-Out turned on). Paste them there. The app never sends them;
 * the simulator shows them so you can see the whole conversation.
 */
export function twilioKeywordReplies(supportEmail: string) {
  const help = supportEmail ? ` Questions: ${supportEmail}.` : "";
  return {
    stop: "Tonight: you're unsubscribed and won't get more texts. Reply START to come back.",
    start:
      "Tonight: welcome back. Weekday dinners resume at 8am. Msg & data rates may apply. Reply HELP for help, STOP to cancel.",
    help: `Tonight: one weekday dinner by text. Reply COOK to cook today's dish.${help} Msg & data rates may apply. Reply STOP to cancel.`,
  };
}
