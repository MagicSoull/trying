import { check } from "./db";
const hosts = new Set([
  "yandex.ru",
  "www.yandex.ru",
  "maps.yandex.ru",
  "yandex.com",
  "www.yandex.com",
  "maps.yandex.com",
  "yandex.kz",
  "maps.yandex.kz",
]);
function safeUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    check(false, "Проверьте ссылку на Яндекс Карты", 400);
  }
  check(
    url.protocol === "https:" &&
      hosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port,
    "Нужна HTTPS-ссылка на Яндекс Карты",
    400,
  );
  check(
    url.pathname.startsWith("/maps") || url.hostname.startsWith("maps."),
    "Нужна ссылка на карту",
    400,
  );
  return url;
}
export async function mapSettings(value: string) {
  if (!value) return { url: "", widget: "" };
  const original = safeUrl(value);
  let url = original;
  for (let i = 0; i < 4; i++) {
    const short = /\/maps\/-\//.test(url.pathname);
    if (!short) break;
    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      check(
        false,
        "Не удалось открыть короткую ссылку. Вставьте полную ссылку карты.",
        400,
      );
    }
    await response.body?.cancel();
    const location = response.headers.get("location");
    check(
      response.status >= 300 && response.status < 400 && location,
      "Не удалось раскрыть ссылку. Вставьте полную ссылку карты.",
      400,
    );
    url = safeUrl(new URL(location, url).href);
  }
  const widget = new URL("https://yandex.ru/map-widget/v1/");
  const org = url.pathname.match(/\/org\/(?:[^/]+\/)?(\d{5,20})(?:\/|$)/)?.[1];
  const coords =
    url.searchParams.get("ll") ||
    url.searchParams.get("pt")?.split(",").slice(0, 2).join(",");
  const pair = coords?.split(",");
  if (org) {
    widget.searchParams.set("oid", org);
    widget.searchParams.set("ol", "biz");
  } else {
    check(
      pair?.length === 2 &&
        pair.every((v) => /^-?\d+(?:\.\d+)?$/.test(v)) &&
        Math.abs(Number(pair[0])) <= 180 &&
        Math.abs(Number(pair[1])) <= 90,
      "В ссылке нет координат или ID организации. Скопируйте ссылку через «Поделиться» на карте.",
      400,
    );
    widget.searchParams.set("ll", pair.join(","));
    widget.searchParams.set("z", "16");
    widget.searchParams.set("pt", pair.join(",") + ",pm2rdm");
  }
  return { url: original.href, widget: widget.href };
}
