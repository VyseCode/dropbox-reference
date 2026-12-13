import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/Toasts";

export const metadata: Metadata = {
  title: "Boxdrop — files, shared simply",
  description: "Boxdrop is a fictional file-storage reference app inspired by Dropbox. All files are simulated metadata.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
