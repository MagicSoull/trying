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
  async function remove(id: string) {
    if (!confirm("Удалить доступ администратора для этого ID?")) return;
    B(true);
    M("");
    try {
      await api("removeAdmin", id);
      router.refresh();
      M("Доступ удалён");
    } catch (error) {
      M(error instanceof Error ? error.message : "Ошибка удаления");
    } finally { B(false); }
  }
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
      (form.elements.namedItem("admins") as HTMLTextAreaElement).value = "";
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
      {!initial && (
        <div className="stack">
          <b>Текущие администраторы</b>
          {settings?.admins.map((id) => (
            <div className="bar" key={id}>
              <span>{id} · {settings.registeredAdmins.includes(id) ? "Вход выполнен" : "Ещё не входил"}</span>
              <button type="button" className="danger" disabled={busy || settings.admins.length <= 1}
                onClick={() => remove(id)}>Удалить доступ</button>
            </div>
          ))}
        </div>
      )}
      <label>
        {initial ? "Telegram ID администраторов" : "Добавить Telegram ID"}
        <textarea
          name="admins"
          rows={3}
          required={initial}
          placeholder="Числовой ID, по одному в строке"
        />
      </label>
      <p>
        Новые ID добавляются к существующим. Удалить доступ можно отдельной кнопкой.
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
