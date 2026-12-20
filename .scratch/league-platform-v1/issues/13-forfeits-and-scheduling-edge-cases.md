Type: grilling
Status: resolved

# Forfeit penalties and scheduling edge cases

## Question

What are the penalties for a forfeit (a loss, a fixed KO differential such as 0-6, anything beyond the standings)? When is the availability deadline (for example 48 hours into the week)? What happens if both Coaches entered availability but there is no overlap, or a Coach misses the agreed time? For Postponement: does it need both Coaches to agree (or an Admin), is there a limit per Coach or per Season, and what happens if a postponed Match also can't be scheduled the next week?

## Answer (partial, 2026-12-20)

A **Forfeit** counts as a **loss plus a −3 Differential** for the forfeiting Coach. Differential
uses the standard draft-league definition (see GLOSSARY). In a Double Forfeit both Coaches take
the loss and the −3. Confirmed: the opponent of a single Forfeit gets the win and **+3**.
Still open: the deadline, no-overlap availability, missed agreed times, and Postponement limits.

## Answer (partial, 2026-12-20): deadline

The **Weekly Deadline** is a fixed day and time each week, set by the Admin during Season/Draft setup
(prefilled with the default) and changeable later in the admin panel. Assumed default (Zach didn't name one): **Sunday 11:59 PM Eastern**. Confirmed: it is **only the
deadline for entering Availability** (and deciding a Postponement). The Match is played at the
time scheduled from the two Availabilities, which is the Coaches' choice; there is no separate
play-by deadline.
Still open: no-overlap availability, missed agreed times, Postponement limits, +3 for the
opponent of a Forfeit.

## Answer (partial, 2026-12-20): no overlap

If both Coaches entered Availability but there is **no overlap**, the Match is **Postponed** to
the next week and the site **prompts both Coaches** to enter Availability for that week.
Assumed: this happens automatically, without either Coach asking.
Still open: play-by time vs Weekly Deadline, missed agreed times, limits on repeated
Postponement, +3 for the opponent of a Forfeit.

## Remaining

- **Postponement has no limit**: a Match can be pushed back any number of times.
- Once a Match has been **postponed more than twice**, an **Admin can force a Forfeit** on a
  Coach (same penalties: loss and −3, opponent win and +3). Assumed: the Admin chooses which
  Coach, or both as a Double Forfeit.
- **Missed agreed time:** a Coach may show up within **±5 hours** of the agreed time. If the
  Battle hasn't happened within that window, the Match is **Postponed** to the next week.
  Assumed: this counts toward the more-than-twice threshold for a forced Forfeit.
- **No-call no-show:** if a Coach doesn't show up in the Match Window and hadn't told their
  opponent or flagged a delay on the site, **Admins are notified**. Assumed: notification is on
  the site (plus Discord if we add a bot), and the site can tell who showed up from Battle
  Server logins during the window.
- **Catch-up Week:** one extra week after the regular Season ends to finish any postponed
  Matches. Assumed: a Match still unplayed after it goes to an Admin, who decides the result or
  forces a Forfeit.

## Addendum (2026-12-20)

Agreed Match times are **visible to every Coach in the League** (so they can spectate). Assumed: individual Availability stays private to the two Coaches.
