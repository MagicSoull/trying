import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import "../styles/azure.css";
import "./style.css";
export const metadata = {
  title: "Студия красоты",
  description: "Услуги мастеров и онлайн-запись.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
