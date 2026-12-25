import { PrepTabs } from "./tabs";

export default function PrepLayout({ children }: LayoutProps<"/prep">) {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Prep Sheet</h1>
      <PrepTabs />
      {children}
    </section>
  );
}
