import { CounterShell } from "@/components/counter/CounterShell";

/** Every counter page shares one staff sign-in and the sidebar (only the page content changes). */
export default function CounterLayout({ children }: LayoutProps<"/counter">) {
  return <CounterShell>{children}</CounterShell>;
}
