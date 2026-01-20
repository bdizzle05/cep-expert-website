'use client'

interface DonateButtonProps {
  stripePaymentLink?: string
}

export default function DonateButton({ stripePaymentLink }: DonateButtonProps) {
  // Get from prop or environment variable (NEXT_PUBLIC_ vars are available in client components)
  const donationLink = stripePaymentLink || process.env.NEXT_PUBLIC_STRIPE_DONATION_LINK

  if (!donationLink) {
    return null // Don't show button if no link is configured
  }

  return (
    <a
      href={donationLink}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-medium rounded-xl shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105 active:scale-95 text-xs sm:text-sm min-h-[44px]"
    >
      <span>💚</span>
      <span className="hidden sm:inline">Donate</span>
    </a>
  )
}

