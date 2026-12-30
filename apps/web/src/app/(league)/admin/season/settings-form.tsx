"use client";

import { useState, type ReactNode } from "react";
import type { Season, SeasonSettings } from "@/lib/season/types";
import { saveSettings } from "./actions";
import { useAct } from "@/lib/season/use-act";

// Counted from the day a week starts, so the deadline moves along when one starts on another day.
const DAYS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Last"];
const ZONES: Record<string, string> = {
  "America/New_York": "Eastern",
  "America/Chicago": "Central",
  "America/Denver": "Mountain",
  "America/Los_Angeles": "Pacific",
  UTC: "UTC",
};
const field = "field w-full bg-surface disabled:opacity-50";

export function SettingsForm({ season }: { season: Season }) {
  const { run, pending, problem } = useAct();
  const [saved, setSaved] = useState(false);
  const s = season.settings;
  const fixed = season.rules_fixed;

  const submit = (form: FormData) => {
    // Disabled fields aren't in the form, so what the draft has fixed keeps its value.
    const text = (key: keyof SeasonSettings | "name" | "minutes", now: string) => {
      const value = form.get(key);
      return typeof value === "string" ? value : now;
    };
    const number = (key: keyof SeasonSettings, now: number) => Number(text(key, String(now)));
    run(async () => {
      const refused = await saveSettings(season.id, text("name", season.name).trim(), {
        roster_size: number("roster_size", s.roster_size),
        point_budget: number("point_budget", s.point_budget),
        tera_captains: number("tera_captains", s.tera_captains),
        tera_budget: number("tera_budget", s.tera_budget),
        pick_timer_seconds: Math.round(
          Number(text("minutes", String(s.pick_timer_seconds / 60))) * 60,
        ),
        battle_bans: text("battle_bans", s.battle_bans.join(","))
          .split(",")
          .map((ban) => ban.trim())
          .filter(Boolean),
        free_agent_trades: number("free_agent_trades", s.free_agent_trades),
        captain_changes: number("captain_changes", s.captain_changes ?? 2),
        free_captain_replacement: form.get("free_captain_replacement") !== null,
        last_trade_day: text("last_trade_day", "") || null,
        deadline_day: number("deadline_day", s.deadline_day),
        deadline_time: text("deadline_time", s.deadline_time),
        deadline_zone: text("deadline_zone", s.deadline_zone),
      });
      setSaved(refused === null);
      return refused;
    });
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Rules</h2>
      <p className="text-sm text-muted">
        {season.format_name}.
        {fixed &&
          " The roster, budget and Tera rules are fixed until every pool's draft is finished."}
        {season.drafting_started &&
          !fixed &&
          " The drafts are finished, so you can correct any rule. Rosters stay as they are, and any that no longer fit are labelled."}
      </p>
      <form
        // onSubmit, not action: React empties a form after its action, and a refused change should
        // stay on screen to be corrected.
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
        onChange={() => setSaved(false)}
        className="grid max-w-3xl gap-4 text-sm sm:grid-cols-3"
      >
        <Field label="Season name">
          <input
            name="name"
            defaultValue={season.name}
            required
            maxLength={100}
            className={field}
          />
        </Field>
        <NumberField
          label="Pokémon per roster"
          name="roster_size"
          value={s.roster_size}
          max={20}
          disabled={fixed}
        />
        <NumberField
          label="Point budget"
          name="point_budget"
          value={s.point_budget}
          max={999}
          disabled={fixed}
        />
        <Field label="Pick timer (minutes)">
          <input
            name="minutes"
            type="number"
            min={0.25}
            max={1440}
            step={0.25}
            required
            defaultValue={s.pick_timer_seconds / 60}
            className={field}
          />
        </Field>
        <NumberField
          label="Tera Captains"
          name="tera_captains"
          value={s.tera_captains}
          min={0}
          max={20}
          disabled={fixed}
        />
        <NumberField
          label="Tera Captain points"
          name="tera_budget"
          value={s.tera_budget}
          min={0}
          max={999}
          disabled={fixed}
        />
        <NumberField
          label="Free agent trades per coach"
          name="free_agent_trades"
          value={s.free_agent_trades}
          min={0}
          max={99}
          disabled={false}
        />
        <NumberField
          label="Tera Captain changes per coach"
          name="captain_changes"
          value={s.captain_changes ?? 2}
          min={0}
          max={99}
          disabled={false}
        />
        <Field label="Last day for trades and captain changes (empty for no end)">
          <input
            name="last_trade_day"
            type="date"
            defaultValue={s.last_trade_day ?? ""}
            className={field}
          />
        </Field>
        <Field label="Weekly deadline (matches are played after it)">
          <select name="deadline_day" defaultValue={s.deadline_day} className={field}>
            {DAYS.map((day, i) => (
              <option key={day} value={i}>
                {day} day of the week
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deadline time">
          <input
            name="deadline_time"
            type="time"
            required
            defaultValue={s.deadline_time}
            className={field}
          />
        </Field>
        <Field label="Time zone">
          <select name="deadline_zone" defaultValue={s.deadline_zone} className={field}>
            {Object.entries(ZONES).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
            {!(s.deadline_zone in ZONES) && <option>{s.deadline_zone}</option>}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input
            type="checkbox"
            name="free_captain_replacement"
            defaultChecked={s.free_captain_replacement ?? true}
          />
          Replacing a Tera Captain dropped in a free agent trade doesn&apos;t use a change
        </label>
        <div className="sm:col-span-3">
          <Field label="Banned moves, abilities and items (separated by commas)">
            <input name="battle_bans" defaultValue={s.battle_bans.join(", ")} className={field} />
          </Field>
        </div>
        <div className="flex items-center gap-3 sm:col-span-3">
          <button disabled={pending} className="btn-main">
            Save rules
          </button>
          {saved && <span role="status">Saved.</span>}
          {problem}
        </div>
      </form>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

function NumberField({
  label,
  name,
  value,
  min = 1,
  max,
  disabled,
}: {
  label: string;
  name: keyof SeasonSettings;
  value: number;
  min?: number;
  max: number;
  disabled: boolean;
}) {
  return (
    <Field label={label}>
      <input
        name={name}
        type="number"
        min={min}
        max={max}
        required
        defaultValue={value}
        disabled={disabled}
        className={field}
      />
    </Field>
  );
}
