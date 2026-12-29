import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import "../styles/azure.css";
import "./style.css";
export const metadata = {
  title: "Лазурь — студия красоты",
  description: "Маникюр, стрижки и укладки. Онлайн-запись к мастеру.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
