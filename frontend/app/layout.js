import "./globals.css";

export const metadata = {
  title: "AgentBond",
  description: "Trust marketplace for AI agents on Base",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
