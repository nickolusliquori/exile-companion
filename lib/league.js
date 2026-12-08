// Picks the league the app should use from GGG's trade league list. Pure, so it can be tested.
// list: [{id, realm}], newest first as GGG sends it. Returns {league, challenge, reason}.
"use strict";
const PERMANENT = /^(standard|hardcore)$/i;
const NOT_MAIN = /standard|hardcore|\bhc\b|ssf|solo|ruthless|private|\(PL\d+\)/i;

// realm: "pc" for PoE1, "poe2" for PoE2's league list. fellBack: the app (not the user) moved to Standard/Hardcore
// because no challenge league was running; the next challenge league that launches is then taken up again.
function pickLeague(list, { current, lastChallenge, pinned, fellBack, realm = "pc" } = {}) {
  const pc = (list || []).filter((l) => l && l.id && (l.realm || realm) === realm);
  const challenge = (pc.find((l) => !NOT_MAIN.test(l.id)) || {}).id || null;
  const exists = (id) => pc.some((l) => l.id === id);
  // between leagues (only the permanent ones listed): Standard, or Hardcore for hardcore players
  const permanent = (cur) => { const hc = /hardcore|\bhc\b/i.test(cur || ""); return (pc.find((l) => (hc ? /^hardcore$/i : /^standard$/i).test(l.id)) || pc.find((l) => /^standard$/i.test(l.id)) || pc[0] || {}).id || null; };
  if (!current) return challenge ? { league: challenge, challenge, reason: "first run" } : { league: permanent(), challenge, reason: "first run, between leagues", fellBack: true };
  if (pinned) return { league: current, challenge, reason: "pinned" };
  if (!challenge) {
    if (exists(current) || PERMANENT.test(current) || !pc.length) return { league: current, challenge, reason: "no challenge league listed", fellBack: !!fellBack };
    return { league: permanent(current), challenge, reason: "ended, between leagues", fellBack: true };
  }
  // the league in use has ended (it's no longer listed): move to the current challenge league
  if (!exists(current) && !PERMANENT.test(current)) return { league: challenge, challenge, reason: "ended" };
  // a new challenge league launched since we last looked, and the user was on the previous one (or the app had
  // only parked them on Standard between leagues)
  if (challenge !== lastChallenge && (current === lastChallenge || (fellBack && PERMANENT.test(current)))) return { league: challenge, challenge, reason: "launched" };
  return { league: current, challenge, reason: "unchanged" };
}
module.exports = { pickLeague };
