import { CounterShell } from "@/components/counter/CounterShell";

// Staff screens draw only after the PIN check in the browser, so Next can't pre-check instant navigation here.
export const instant = false;

/** Every counter page shares one staff sign-in and the sidebar (only the page content changes). */
export default function CounterLayout({ children }: LayoutProps<"/counter">) {
  return <CounterShell>{children}</CounterShell>;
}
