/*
 * ApiKeyModal.jsx - The popup that asks for your Deepgram API key
 * 
 * Shows up when you first open the app or when you click Settings
 * User enters their API key, we save it, and then they can start transcribing
 */

import React, { useState } from 'react'
import './ApiKeyModal.css'

export default function ApiKeyModal({ onSave, onClose }) {
  const [key, setKey] = useState('')
  const [loading, setLoading] = useState(false)

  // when user clicks save, call the onSave callback from parent
  const handleSave = async () => {
    if (!key.trim()) {
      alert('Please enter an API key')
      return
    }

    setLoading(true)
    try {
      await onSave(key.trim())
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2>Welcome to Wispr Flow Clone</h2>
        <p>Enter your Deepgram API key to get started</p>
        
        {/* password type so the key is hidden */}
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Deepgram API Key"
          className="api-key-input"
          autoFocus
        />

        <div className="modal-actions">
          <button onClick={handleSave} disabled={loading} className="btn-primary">
            {loading ? 'Saving...' : 'Save & Continue'}
          </button>
        </div>

        {/* helpful link to get an api key */}
        <div className="help-text">
          <small>
            Get your API key from{' '}
            <a href="https://console.deepgram.com/" target="_blank" rel="noopener noreferrer">
              Deepgram Console
            </a>
          </small>
        </div>
      </div>
    </div>
  )
}
