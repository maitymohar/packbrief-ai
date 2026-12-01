import type { Metadata } from "next";
import "./globals.css";
import Splash from "@/components/Splash";

// Runs before first paint: skip the intro on later page loads in the same browser session.
// Once the intro has played, mark it done so screens shown later (e.g. back to step 1) enter at once.
const ARRIVAL_SCRIPT = `try{var d=document.documentElement,m=function(){d.setAttribute("data-arrived","")};if(sessionStorage.getItem("pb-arrived"))m();else setTimeout(m,1800);sessionStorage.setItem("pb-arrived","1")}catch(e){}`;

export const metadata: Metadata = {
  title: "PackBrief AI",
  description: "Turn packaging change-request emails into audited, row-by-row artwork revision briefs.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ARRIVAL_SCRIPT }} />
      </head>
      <body>
        <Splash />
        {children}
      </body>
    </html>
  );
}
