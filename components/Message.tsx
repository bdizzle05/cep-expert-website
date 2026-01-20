'use client'

import { MessageData } from './ChatBox'

interface MessageProps {
  message: MessageData
  index: number
}

export default function Message({ message, index }: MessageProps) {
  const isUser = message.role === 'user'

  return (
    <div
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-fade-in`}
      style={{ animationDelay: `${index * 0.05}s` }}
    >
      <div className={`flex items-start gap-2 sm:gap-3 max-w-full sm:max-w-3xl ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
        {/* Avatar */}
        {!isUser && (
          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center flex-shrink-0 shadow-md">
            <span className="text-white text-[10px] sm:text-xs font-bold">CEP</span>
          </div>
        )}

        {/* Message Bubble */}
        <div
          className={`rounded-2xl px-4 py-3 sm:px-5 sm:py-4 shadow-lg ${
            isUser
              ? 'bg-gradient-to-br from-indigo-600 to-purple-600 text-white'
              : 'bg-white/95 backdrop-blur-sm text-gray-900 border border-white/50'
          }`}
        >
          <div className="prose prose-sm max-w-none">
            {message.content.split('\n').map((line, lineIndex) => {
              // Handle markdown-style formatting
              if (line.trim().startsWith('**') && line.trim().endsWith('**')) {
                return (
                  <p key={lineIndex} className={`font-semibold ${lineIndex > 0 ? 'mt-3' : ''}`}>
                    {line.replace(/\*\*/g, '')}
                  </p>
                )
              }
              return (
                <p key={lineIndex} className={`${lineIndex > 0 ? 'mt-2' : ''} leading-relaxed`}>
                  {line || '\u00A0'}
                </p>
              )
            })}
          </div>

          {message.citations && message.citations.length > 0 && (
            <div className={`mt-4 pt-4 border-t ${isUser ? 'border-white/30' : 'border-gray-200'}`}>
              <p className={`text-xs font-semibold mb-2 ${isUser ? 'text-white/90' : 'text-gray-700'}`}>
                📚 Sources:
              </p>
              <ul className="text-xs space-y-1.5">
                {message.citations.map((citation, index) => (
                  <li key={index} className={isUser ? 'text-white/90' : 'text-gray-600'}>
                    <span className="font-medium">{citation.title}</span>
                    {citation.page_number && ` (Page ${citation.page_number})`}
                    {citation.source_url && (
                      <a
                        href={citation.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`ml-2 ${isUser ? 'text-white underline' : 'text-indigo-600 hover:text-indigo-700 underline'}`}
                      >
                        View →
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* User Avatar */}
        {isUser && (
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-full flex items-center justify-center flex-shrink-0 shadow-md">
            <span className="text-white text-xs font-bold">You</span>
          </div>
        )}
      </div>
    </div>
  )
}

