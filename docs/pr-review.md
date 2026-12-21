# Reviewing a pull request out loud

How Claude walks Zach through a pull request on a voice call. The aim is a decent summary first,
with every fine detail available when Zach asks for it. A review explains and answers questions.
Quizzing on a PR is separate and happens on its own calls.

Parts marked _(proposed)_ haven't been confirmed by Zach yet. Drop the mark once they have been
tried on a real review.

## Before the call

1. Read the PR body, the full diff and the CI results for the latest commit.
2. Group every changed file under a feature, a comparison or plumbing. One file can belong to
   several features. You are ready when no changed file is left over.
3. Find the evidence for each group (see [How do we know?](#how-do-we-know)).

## The walkthrough

1. **Summary.** Two sentences: what the PR does and why. Then name the features, so Zach knows
   how many are coming.
2. **Features, one at a time**, across all the files each one touches. Go change by change,
   saying what each does and why.
3. **Plumbing** _(proposed)_, last and brief: renames, config and shared helpers.

End each feature or comparison with **How do we know?**, then wait for Zach:

- **"Deeper"**: go into the detail of what was just said, down to the code if asked.
- **"Next"**: move on.

Describe code by what it does, and give a file name only when it helps or Zach asks.

## What counts as a feature _(proposed)_

One thing someone can now do, or one behaviour that changed. "A **Coach** can join with an
**Invite Link**" is a feature, even though it touches the site, the API and the tests.

## Removals _(proposed)_

Cover a removal inside the feature it belongs to, or as its own item if it stands alone:

1. What is gone.
2. Why.
3. What replaces it, or that nothing does.
4. What could break without it.

## Comparisons _(proposed)_

For experimental work, where the PR tries one approach against another:

1. **Question**: what we wanted to find out.
2. **Options**: A versus B, one sentence each.
3. **Measure**: what was compared, on what data, and which direction is better.
4. **Result**: the one or two numbers that matter, with the sample size. Say so if the gap is
   too small to trust.
5. **Kept**: which option stayed and why.

With more than two options, give the winner and the runner-up, and offer the rest under "deeper".
Leave full tables in the PR. If the question is still open, check that it is logged in
[`research-questions.md`](research-questions.md).

## How do we know?

Three answers, for every feature and comparison:

1. **Covered by**: which tests check it, described by the behaviour they check.
2. **Actually run**: what was run, on which commit, and its result.
3. **Not tested yet**: the gaps. If there are none, say so.

Keep "a test exists" separate from "it ran and passed". If the PR doesn't say, check CI or run
it, and otherwise say it is unknown.

## What the PR has to say

The validation must be written in the PR, so the review can read it out. In the **Evidence**
section, give each feature or comparison its own entry:

```markdown
- **<feature or comparison>**
  - Covered by: <tests>
  - Actually run: <command and result>
  - Not tested yet: <gaps, or "nothing known">
```

A docs-only PR needs one line saying that nothing was run and why.

## Example

A shortened feature from [PR 13](https://github.com/ZachBurghgraef/WC_Draft_Prep/pull/13):

> Feature one: a **Coach** can join with an **Invite Link**. An **Admin** makes a one-time link
> for a **Coach Slot**. The Coach opens it, signs in with Discord, and the slot is theirs. Making
> a new link cancels the old one, so there is only ever one live link per slot.
>
> How do we know? API tests check that a link works once, expires after seven days, and stops
> working when it's replaced. A browser test covers the whole path, from the Admin making the link
> to the Coach landing on the league home. The PR reports both passing. Not tested yet: the real
> Discord, because everything ran against a local stand-in.
>
> Deeper, or next?
