"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, type Data } from "./shared";

export function TelegramSetup({
  initial = false,
  settings,
}: {
  initial?: boolean;
  settings?: Data["telegram"];
}) {
  const router = useRouter();
  const [busy, B] = useState(false),
    [message, M] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fd = new FormData(form);
    const admins = String(fd.get("admins") || "")
      .split(/[\s,;]+/)
      .filter(Boolean);
    B(true);
    M("");
    try {
      await api(initial ? "setupBot" : "configureBot", {
        token: String(fd.get("token") || ""),
        admins,
        setupKey: initial ? String(fd.get("setupKey") || "") : undefined,
      });
      if (initial) {
        router.push("/admin");
        return;
      }
      (form.elements.namedItem("token") as HTMLInputElement).value = "";
      router.refresh();
      M("Настройки сохранены");
    } catch (error) {
      M(error instanceof Error ? error.message : "Ошибка сохранения");
    } finally {
      B(false);
    }
  }
  return (
    <form className="stack" onSubmit={save}>
      {initial && (
        <label>
          Ключ первичной настройки
          <input type="password" name="setupKey" required autoComplete="off" />
        </label>
      )}
      {!initial && (
        <p>
          {settings?.name ? "Бот @" + settings.name : "Бот ещё не настроен"}
        </p>
      )}
      <label>
        Токен Telegram-бота
        <input
          type="password"
          name="token"
          autoComplete="new-password"
          required={initial || !settings?.name}
          placeholder={
            initial
              ? "Токен BotFather"
              : "Оставьте пустым, чтобы сохранить текущий"
          }
        />
      </label>
      <label>
        Telegram ID администраторов
        <textarea
          name="admins"
          rows={3}
          required
          defaultValue={settings?.admins.join("\n") || ""}
          placeholder="Числовой ID, по одному в строке"
        />
      </label>
      <p>
        Нужен хотя бы один администратор. При изменении списка сохраните свой
        ID.
      </p>
      {!initial && !settings?.encryptionReady && (
        <p role="alert">
          Для сохранения токена задайте CONFIG_ENCRYPTION_KEY на сервере.
        </p>
      )}
      <button className="btn small" disabled={busy}>
        {initial ? "Настроить" : "Сохранить"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
