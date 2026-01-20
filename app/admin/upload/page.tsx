'use client'

import UploadDocument from '@/components/UploadDocument'
import Link from 'next/link'

export default function UploadPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-900 to-purple-800">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-white/20 shadow-sm px-6 py-5">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                  <span className="text-white font-bold text-lg">CEP</span>
                </div>
                <div>
                  <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                    CEP Expert
                  </h1>
                  <p className="text-sm text-gray-600">
                    Document Upload
                  </p>
                </div>
              </Link>
            </div>
            <Link
              href="/"
              className="px-4 py-2 text-gray-700 hover:text-purple-600 transition-colors"
            >
              ← Back to Chat
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-6 sm:p-8 md:p-10">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-2">
              Upload Document
            </h2>
            <p className="text-gray-600">
              Add documents to the knowledge base. Supported formats: PDF, TXT, MD (max 10MB)
            </p>
          </div>

          <UploadDocument />
        </div>
      </main>
    </div>
  )
}

