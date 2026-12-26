/** The label on a Roster that doesn't fit its Season's rules, or nothing if it does. */
export function RosterProblems({ problems }: { problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return (
    <p className="w-full text-sm text-amber-300">
      <span className="font-medium">Doesn&apos;t fit this season&apos;s rules.</span>{" "}
      {problems.join(" ")}
    </p>
  );
}
