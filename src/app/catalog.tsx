"use client";
import { mediaUrl } from "./shared";
import { useState, useRef } from "react";
import {
  Flower2,
  Scissors,
  Sparkles,
  Paintbrush,
  Palette,
  Heart,
  Eye,
  Gem,
  Waves,
  Sun,
  Leaf,
  WandSparkles,
  ChevronLeft,
  ChevronRight,
  Expand,
} from "lucide-react";
import { icons, type IconKey } from "../icons";
import type { Data, Offer } from "./shared";
const symbols = {
  auto: WandSparkles,
  flower: Flower2,
  scissors: Scissors,
  stars: Sparkles,
  brush: Paintbrush,
  palette: Palette,
  heart: Heart,
  eye: Eye,
  gem: Gem,
  waves: Waves,
  sun: Sun,
  leaf: Leaf,
};
const labels = [
  "Автоматически",
  "Цветок",
  "Ножницы",
  "Искры",
  "Кисть",
  "Палитра",
  "Сердце",
  "Глаз",
  "Кристалл",
  "Волны",
  "Солнце",
  "Лист",
];
export function serviceIcon(o: Offer) {
  return o.icon && o.icon !== "auto"
    ? symbols[o.icon] || Sparkles
    : /маникюр/i.test(o.title)
      ? Flower2
      : /стриж/i.test(o.title)
        ? Scissors
        : Sparkles;
}
export function IconPicker({ value }: { value?: IconKey | null }) {
  return (
    <fieldset className="iconPicker">
      <legend>Иконка услуги</legend>
      {icons.map((key, i) => {
        const Icon = symbols[key];
        return (
          <label key={key} title={labels[i]}>
            <input
              type="radio"
              name="icon"
              aria-label={labels[i]}
              value={key}
              defaultChecked={key === (value || "auto")}
            />
            <span>
              <Icon size={21} />
              {i === 0 && "Авто"}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
export function Rubles({ value }: { value?: number }) {
  const [digits, set] = useState(value?.toString() ?? "");
  return (
    <label>
      Цена
      <span className="rubles">
        <input
          aria-label="Цена в рублях"
          required
          inputMode="numeric"
          placeholder="0"
          value={digits ? Number(digits).toLocaleString("ru-RU") : ""}
          onChange={(e) => {
            const n = e.target.value.replace(/\s/g, "");
            if (/^\d{0,7}$/.test(n) && Number(n) <= 1000000) set(n);
          }}
        />
        <b>₽</b>
      </span>
      <input type="hidden" name="price" value={digits} />
    </label>
  );
}
export function Portfolio({
  works,
  media,
  remove,
}: {
  works: Data["works"];
  media: string;
  remove?: (id: number) => void;
}) {
  const [pos, set] = useState(0),
    start = useRef(0),
    dialog = useRef<HTMLDialogElement>(null);
  const n = works.length;
  if (!n) return null;
  const i = Math.min(pos, n - 1),
    work = works[i];
  function change(delta: number) {
    set((i + delta + n) % n);
  }
  const controls = n > 1 && (
    <div className="slideControls">
      <button aria-label="Предыдущая работа" onClick={() => change(-1)}>
        <ChevronLeft />
      </button>
      <span aria-live="polite">
        {i + 1} / {n}
      </span>
      <button aria-label="Следующая работа" onClick={() => change(1)}>
        <ChevronRight />
      </button>
    </div>
  );
  return (
    <div
      className="portfolioSlider"
      role="region"
      aria-label="Портфолио"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") change(1);
        if (e.key === "ArrowLeft") change(-1);
      }}
      onTouchStart={(e) => (start.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const delta = start.current - e.changedTouches[0].clientX;
        if (Math.abs(delta) > 45) change(delta > 0 ? 1 : -1);
      }}
    >
      <button
        className="thumb"
        aria-label="Увеличить работу"
        onClick={() => dialog.current?.showModal()}
      >
        <img className="slideBg" alt="" src={mediaUrl(media, work.key)} />
        <img
          key={work.id}
          className="slideImage"
          src={mediaUrl(media, work.key)}
          alt={"Работа " + (i + 1)}
        />
        <Expand />
      </button>
      {controls}
      {remove && (
        <button className="danger" onClick={() => remove(work.id)}>
          Убрать из портфолио
        </button>
      )}
      <dialog className="viewer" ref={dialog}>
        <img alt="Работа мастера" src={mediaUrl(media, work.key)} />
        <div className="bar">
          {controls}
          <button onClick={() => dialog.current?.close()}>Закрыть</button>
        </div>
      </dialog>
    </div>
  );
}
