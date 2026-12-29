"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { clock, dateOf, type Data } from "./shared";

type WindowUpdate = { mid: number; date: string; enabled: boolean; times: number[] };
export function WindowEditor({ data, team, busy, save }: {
  data: Data;
  team: Data["masters"];
  busy: boolean;
  save: (p: WindowUpdate) => Promise<void>;
}) {
  const [mid, setMid] = useState(team.find((m) => m.active)?.id || team[0]?.id || 0);
  const [date, setDate] = useState(dateOf(new Date(data.now), data.zone));
  const master = team.find((m) => m.id === mid);
  const days = (data.windows || []).filter((w) => w.mid === mid);
  const today = dateOf(new Date(data.now), data.zone);
  const times = days.find((w) => w.day === date)?.times || [];
  if (!master) return <p>Сначала добавьте мастера.</p>;
  return (
    <article className="stack">
      <h3>Работа по окнам</h3>
      <p>Укажите отдельные времена начала для каждой даты. В режиме окон недельный график не используется.</p>
      <label>
        Мастер
        <select value={mid} onChange={(e) => setMid(Number(e.target.value))}>
          {team.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label>
        Дата
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || date)} />
      </label>
      {!!days.length && (
        <div className="row">
          {days.filter((w) => w.day >= today).map((w) => (
            <button type="button" className={date === w.day ? "btn small" : "btn small soft"}
              key={w.day} onClick={() => setDate(w.day)}>{w.day}</button>
          ))}
        </div>
      )}
      {days.some((w) => w.day < today) && (
        <details>
          <summary>Прошедшие окна</summary>
          <div className="row">
            {days.filter((w) => w.day < today).map((w) => (
              <button type="button" className={date === w.day ? "btn small" : "btn small soft"}
                key={w.day} onClick={() => setDate(w.day)}>{w.day}</button>
            ))}
          </div>
        </details>
      )}
      <WindowDay key={mid + date + String(master.window_mode) + JSON.stringify(times)}
        mid={mid} date={date} initial={times} mode={!!master.window_mode} busy={busy} save={save} />
    </article>
  );
}
function WindowDay({ mid, date, initial, mode, busy, save }: {
  mid: number; date: string; initial: number[]; mode: boolean; busy: boolean;
  save: (p: WindowUpdate) => Promise<void>;
}) {
  const [enabled, setEnabled] = useState(mode);
  const [times, setTimes] = useState(initial);
  const [time, setTime] = useState(600);
  return (
    <form className="stack" onSubmit={(e) => {
      e.preventDefault();
      void save({mid, date, enabled, times});
    }}>
      <label className="row">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Принимать записи только по указанным окнам
      </label>
      <div className="row">
        <select aria-label="Время начала" value={time} onChange={(e) => setTime(Number(e.target.value))}>
          {Array.from({length: 96}, (_, i) => <option key={i} value={i * 15}>{clock(i * 15)}</option>)}
        </select>
        <button type="button" className="btn soft" disabled={times.includes(time)}
          onClick={() => setTimes([...times, time].sort((a,b) => a-b))}><Plus size={18} /> Добавить окно</button>
      </div>
      <div className="row">
        {times.map((x) => (
          <button type="button" className="btn small soft" key={x}
            aria-label={"Удалить окно " + clock(x)}
            onClick={() => setTimes(times.filter((t) => t !== x))}>{clock(x)} <X size={15} /></button>
        ))}
        {!times.length && <span>На эту дату окон нет.</span>}
      </div>
      <button className="btn" disabled={busy}>Сохранить окна</button>
    </form>
  );
}
