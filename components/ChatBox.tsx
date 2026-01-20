'use client'

import { useState, useRef, useEffect } from 'react'
import Message from './Message'
import ChatInput from './ChatInput'
import DonateButton from './DonateButton'
import UsageTracker from './UsageTracker'

export interface MessageData {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: Array<{
    title: string
    source_url?: string
    page_number?: number
    section_header?: string
  }>
}

export default function ChatBox() {
  const [messages, setMessages] = useState<MessageData[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSendMessage = async (content: string) => {
    // Add user message
    const userMessage: MessageData = {
      id: Date.now().toString(),
      role: 'user',
      content,
    }
    setMessages(prev => [...prev, userMessage])

    // Add placeholder for assistant message
    const assistantMessageId = (Date.now() + 1).toString()
    setMessages(prev => [...prev, {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
    }])
    setIsLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: content }),
      })

      if (!response.ok) {
        throw new Error('Failed to get response')
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      if (!reader) {
        throw new Error('No response body')
      }

      let fullContent = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value)
        fullContent += chunk

        // Update the assistant message with streaming content
        setMessages(prev => prev.map(msg =>
          msg.id === assistantMessageId
            ? { ...msg, content: fullContent }
            : msg
        ))
      }
    } catch (error: any) {
      setMessages(prev => prev.map(msg =>
        msg.id === assistantMessageId
          ? { ...msg, content: `Error: ${error.message}` }
          : msg
      ))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-white/20 shadow-sm px-4 sm:px-6 py-4 sm:py-5">
        <div className="max-w-4xl mx-auto">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                <span className="text-white font-bold text-base sm:text-lg">CEP</span>
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                  CEP Expert
                </h1>
                <p className="text-xs sm:text-sm text-gray-600">
                  Certified Equity Professional Assistant
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <UsageTracker />
              <DonateButton />
            </div>
          </div>
        </div>
      </header>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex items-center justify-center h-full min-h-[60vh] px-4">
              <div className="text-center max-w-lg w-full">
                <div className="mb-4 sm:mb-6">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-3xl flex items-center justify-center mx-auto shadow-2xl mb-4 animate-pulse">
                    <span className="text-white font-bold text-2xl sm:text-3xl">CEP</span>
                  </div>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2 sm:mb-3">
                  Welcome to CEP Expert
                </h2>
                <p className="text-white/90 text-base sm:text-lg mb-4 sm:mb-6 px-2">
                  Ask me anything about equity compensation, stock options, RSUs, tax treatment, and more.
                </p>
                <div className="flex flex-wrap gap-2 justify-center px-2">
                  <span className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/20 backdrop-blur-sm rounded-full text-white text-xs sm:text-sm">Section 83(b)</span>
                  <span className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/20 backdrop-blur-sm rounded-full text-white text-xs sm:text-sm">ISO vs NSO</span>
                  <span className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/20 backdrop-blur-sm rounded-full text-white text-xs sm:text-sm">Tax Treatment</span>
                  <span className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/20 backdrop-blur-sm rounded-full text-white text-xs sm:text-sm">Vesting Schedules</span>
                </div>
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <Message key={message.id} message={message} index={index} />
          ))}
          {isLoading && messages.length > 0 && (
            <div className="flex justify-start animate-fade-in">
              <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-lg p-5 max-w-3xl">
                <div className="flex space-x-2">
                  <div className="w-3 h-3 bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full animate-bounce"></div>
                  <div className="w-3 h-3 bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                  <div className="w-3 h-3 bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="bg-white/80 backdrop-blur-md border-t border-white/20 shadow-lg">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 md:px-6 py-3 sm:py-4">
          <ChatInput onSend={handleSendMessage} disabled={isLoading} />
        </div>
      </div>
    </div>
  )
}

