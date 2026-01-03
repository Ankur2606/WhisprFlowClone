/*
 * SegmentHistory.jsx - Shows the list of past transcripts
 * 
 * This component displays up to 10 most recent transcripts
 * Each one has a timestamp and a copy button
 */

import React from 'react'
import { invoke } from '@tauri-apps/api/core'

export default function SegmentHistory({ segments, onCopy }) {
  
  // copy text to clipboard when user clicks the copy button
  const handleCopy = async (text) => {
    try {
      // try using our rust backend first
      await invoke('copy_to_clipboard', { text })
      onCopy && onCopy(text)
    } catch (error) {
      // fallback to browser clipboard api
      console.error('Failed to copy:', error)
      navigator.clipboard.writeText(text)
    }
  }

  // format the timestamp nicely - show time if today, otherwise show date
  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp)
    const today = new Date()
    const isToday = date.toDateString() === today.toDateString()
    
    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  // if no transcripts yet, show a helpful message
  if (segments.length === 0) {
    return (
      <>
        <h2>Transcript History</h2>
        <div style={{ padding: '20px', textAlign: 'center', color: '#86868b', fontSize: '14px' }}>
          <p style={{ margin: '0 0 4px 0' }}>No transcripts yet</p>
          <small>Press Ctrl+Space to start</small>
        </div>
      </>
    )
  }

  // render the list of transcripts
  return (
    <>
      <h2>Transcript History</h2>
      <div className="segments-list">
        {segments.map((segment) => (
          <div key={segment.id} className="segment-item">
            <span className="segment-time">{formatTimestamp(segment.timestamp)}</span>
            <span className="segment-text">{segment.text}</span>
            <button onClick={() => handleCopy(segment.text)} className="segment-copy">
              Copy
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
