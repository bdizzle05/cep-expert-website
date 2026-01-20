import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'CEP Expert - Certified Equity Professional Assistant',
  description: 'AI-powered assistant for Certified Equity Professional expertise',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

