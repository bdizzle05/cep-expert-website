'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'

interface UsageData {
  tavilyCalls: { current: number; limit?: number }
  openaiTokens: { current: number; limit?: number }
  openaiCost: { current: number; limit?: number }
}

export default function UsageTracker() {
  const [isOpen, setIsOpen] = useState(false)
  const [usage, setUsage] = useState<UsageData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const loadUsage = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/usage')
      if (!response.ok) {
        throw new Error('Failed to fetch usage data')
      }
      const data = await response.json()
      setUsage(data)
    } catch (err: any) {
      setError(err.message || 'Failed to load usage data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadUsage()
    }
  }, [isOpen])

  const getPercentage = (current: number, limit?: number) => {
    if (!limit) return null
    return Math.min((current / limit) * 100, 100)
  }

  const getStatusColor = (current: number, limit?: number) => {
    if (!limit) return 'bg-gray-200'
    const percentage = (current / limit) * 100
    if (percentage >= 90) return 'bg-red-500'
    if (percentage >= 75) return 'bg-yellow-500'
    return 'bg-green-500'
  }

  return (
    <>
      {/* Icon Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="px-3 py-2 sm:px-4 bg-gradient-to-r from-blue-500 to-cyan-600 text-white rounded-xl hover:from-blue-600 hover:to-cyan-700 transition-all duration-200 shadow-md hover:shadow-lg font-medium text-xs sm:text-sm min-h-[44px] flex items-center justify-center gap-1.5 sm:gap-2"
        title="View Usage Statistics"
      >
        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <span className="hidden sm:inline">Usage</span>
      </button>

      {/* Modal Overlay - Using Portal */}
      {isOpen && mounted && createPortal(
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsOpen(false)}
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full my-auto flex flex-col max-h-[calc(100vh-2rem)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex-shrink-0 bg-gradient-to-r from-blue-500 to-cyan-600 text-white p-4 sm:p-5 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-xl sm:text-2xl font-bold">Usage Statistics</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white/80 hover:text-white transition-colors p-1 flex-shrink-0"
                aria-label="Close"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content - Scrollable */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 min-h-0">
              {loading && (
                <div className="text-center py-12">
                  <div className="inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <p className="mt-4 text-gray-600 text-sm">Loading usage data...</p>
                </div>
              )}

              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
                  {error}
                </div>
              )}

              {usage && !loading && (
                <>
                  {/* Tavily Calls */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-900">Tavily API Calls</h3>
                      <span className="text-sm text-gray-600">
                        {usage.tavilyCalls.current.toLocaleString()}
                        {usage.tavilyCalls.limit && ` / ${usage.tavilyCalls.limit.toLocaleString()}`}
                      </span>
                    </div>
                    {usage.tavilyCalls.limit ? (
                      <>
                        <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-300 ${getStatusColor(
                              usage.tavilyCalls.current,
                              usage.tavilyCalls.limit
                            )}`}
                            style={{
                              width: `${getPercentage(usage.tavilyCalls.current, usage.tavilyCalls.limit)}%`,
                            }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {getPercentage(usage.tavilyCalls.current, usage.tavilyCalls.limit)?.toFixed(1)}% used
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-500">No limit configured</p>
                    )}
                  </div>

                  {/* OpenAI Tokens */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-900">OpenAI Tokens</h3>
                      <span className="text-sm text-gray-600">
                        {usage.openaiTokens.current.toLocaleString()}
                        {usage.openaiTokens.limit && ` / ${usage.openaiTokens.limit.toLocaleString()}`}
                      </span>
                    </div>
                    {usage.openaiTokens.limit ? (
                      <>
                        <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-300 ${getStatusColor(
                              usage.openaiTokens.current,
                              usage.openaiTokens.limit
                            )}`}
                            style={{
                              width: `${getPercentage(usage.openaiTokens.current, usage.openaiTokens.limit)}%`,
                            }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {getPercentage(usage.openaiTokens.current, usage.openaiTokens.limit)?.toFixed(1)}% used
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-500">No limit configured</p>
                    )}
                  </div>

                  {/* OpenAI Cost */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-900">OpenAI Cost</h3>
                      <span className="text-sm text-gray-600">
                        ${usage.openaiCost.current.toFixed(2)}
                        {usage.openaiCost.limit && ` / $${usage.openaiCost.limit.toFixed(2)}`}
                      </span>
                    </div>
                    {usage.openaiCost.limit ? (
                      <>
                        <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-300 ${getStatusColor(
                              usage.openaiCost.current,
                              usage.openaiCost.limit
                            )}`}
                            style={{
                              width: `${getPercentage(usage.openaiCost.current, usage.openaiCost.limit)}%`,
                            }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {getPercentage(usage.openaiCost.current, usage.openaiCost.limit)?.toFixed(1)}% used
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-500">No limit configured</p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-gray-200">
                    <p className="text-xs text-gray-500 text-center">
                      Monthly usage statistics. Resets at the start of each month.
                    </p>
                  </div>
                </>
              )}

              {/* Refresh Button */}
              {usage && !loading && (
                <div className="flex-shrink-0 pt-2">
                  <button
                    onClick={loadUsage}
                    className="w-full px-4 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-gray-700 font-medium transition-colors text-sm"
                  >
                    Refresh
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

