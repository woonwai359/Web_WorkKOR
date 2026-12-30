import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "รับของแทน",
  description: "รับของแทนเจ้าของด้วย PIN และการอนุญาตจากเจ้าของ",
  alternates: { canonical: "/pickup" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
