"use client";

import { useState } from "react";
import type { StyleCriteria } from "@/lib/types";
import { inputCls } from "./ui";

export function StyleFields({ initial }: { initial: StyleCriteria }) {
  const [mode, setMode] = useState(initial.mode);
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Stil der Inhalte</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {([
          ["auto", "App entscheidet", "Ton, Personen und Räume werden aus deiner Seite abgeleitet."],
          ["manual", "Selbst festlegen", "Du gibst Tonalität, Personen und Räumlichkeiten vor."],
        ] as const).map(([value, title, text]) => (
          <label key={value} className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="styleMode" value={value} checked={mode === value} onChange={() => setMode(value)} className="mt-1" />
            <span><strong>{title}</strong><br /><span className="text-slate-600">{text}</span></span>
          </label>
        ))}
      </div>
      {
        <div className={mode === "manual" ? "space-y-3" : "hidden"}>
          <label className="block text-sm font-medium">Tonalität
            <input name="tonality" defaultValue={initial.tonality} placeholder="z. B. herzlich, locker (du)" maxLength={200} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm font-medium">Personen
            <input name="people" defaultValue={initial.people} placeholder="z. B. Gäste und Team, natürlich" maxLength={300} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm font-medium">Räumlichkeiten
            <input name="rooms" defaultValue={initial.rooms} placeholder="z. B. heller Gastraum, Terrasse" maxLength={300} className={`${inputCls} mt-1`} />
          </label>
        </div>
      }
    </fieldset>
  );
}
