/*
 * App.jsx - The main app component for Wispr Flow Clone
 * 
 * This is basically the brain of our voice transcription app.
 * It handles:
 * - Recording audio when you hold Ctrl+Space
 * - Sending audio to Deepgram for transcription
 * - Displaying the transcript and saving it to history
 */

import React, { useState, useEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { createClient, LiveTranscriptionEvents } from "@deepgram/sdk"
import ApiKeyModal from './components/ApiKeyModal'
import SegmentHistory from './components/SegmentHistory'


//soundeffects- we load these at the start so they play instantly

const startSound = new Audio('/sounds/start.mp3')   // plays when you START recording
const endSound = new Audio('/sounds/end.mp3')       // plays when you STOP recording  
const sorrySound = new Audio('/sounds/sorry.mp3')   // plays if we didn't catch any speech
startSound.volume = 0.5
endSound.volume = 0.5
sorrySound.volume = 0.5

export default function App() {

// STATE - all the stuff our app needs to remember

  const [apiKey, setApiKey] = useState(null)              // deepgram api key
  const apiKeyRef = useRef(null)                          // we need a ref too because of async stuff
  const [showApiKeyModal, setShowApiKeyModal] = useState(false)
  const [recording, setRecording] = useState(false)       // are we recording right now?
  const [currentTranscript, setCurrentTranscript] = useState('')  // what we're transcribing live
  const currentTranscriptRef = useRef('')                 // ref version for async callbacks
  const [lastTranscript, setLastTranscript] = useState('')  // the last completed transcript (editable)
  const [segments, setSegments] = useState([])            // history of all transcripts
  const [micReady, setMicReady] = useState(false)         // did we get mic permission?
  const [showOverlay, setShowOverlay] = useState(false)   // show the big recording overlay?
  
  
  // REFS - these are like state but don't cause re-renders
  // we use these for the audio/connection stuff
  
  const deepgramConnectionRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioContextRef = useRef(null)
  const processorRef = useRef(null)
  const finalTranscriptResolverRef = useRef(null)  // this is for waiting until we get the final transcript

  
  // MICROPHONE SETUP
  // we ask for mic permission early so recording starts fast
  
  const initializeMicrophone = async () => {
    try {
      console.log('Requesting microphone access...')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      setMicReady(true)
      console.log('Microphone ready!')
    } catch (error) {
      console.error('Failed to get microphone access:', error)
    }
  }

  // helper to play sounds - resets to start so you can spam it
  const playSound = (sound) => {
    sound.currentTime = 0
    sound.play().catch(e => console.log('Sound play failed:', e))
  }

  
  // START RECORDING
  // this is the big one - sets up mic -> deepgram pipeline
  
  const startRecording = async () => {
    console.log('Starting recording...')
    
    // play the start sound so user knows we're recording
    playSound(startSound)
    
    // make sure we have mic access
    if (!mediaStreamRef.current) {
      await initializeMicrophone()
    }

    const stream = mediaStreamRef.current
    if (!stream) {
      console.error('No microphone stream available')
      return
    }

    
    // AUDIO CONTEXT SETUP
    // this is the Web Audio API stuff - we need 16kHz for Deepgram
    
    const audioContext = new AudioContext({ sampleRate: 16000 })
    audioContextRef.current = audioContext
    
    const source = audioContext.createMediaStreamSource(stream)
    const processor = audioContext.createScriptProcessor(4096, 1, 1)
    processorRef.current = processor

    
    // DEEPGRAM CONNECTION
    // we use their SDK to connect and stream audio
    // nova-2 is their best model, smart_format adds punctuation
    
    const deepgram = createClient(apiKeyRef.current)
    const connection = deepgram.listen.live({
      model: "nova-2",
      language: "en-US",
      smart_format: true,
      interim_results: true,
      encoding: "linear16",
      sample_rate: 16000,
    })

    deepgramConnectionRef.current = connection

    
    // AUDIO BUFFERING
    // we buffer audio while waiting for deepgram to connect
    // otherwise we'd lose the first few words
    
    let audioBuffer = []
    let isConnected = false

    // this runs every time we have new audio data (~60 times/sec)
    processor.onaudioprocess = (e) => {
      // get the raw audio samples
      const inputData = e.inputBuffer.getChannelData(0)
      
      // convert float32 (-1 to 1) to int16 (what deepgram wants)
      const pcm = new Int16Array(inputData.length)
      for (let i = 0; i < inputData.length; i++) {
        pcm[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7fff
      }
      
      if (isConnected && connection.getReadyState() === 1) {
        // send any buffered audio first
        while (audioBuffer.length > 0) {
          connection.send(audioBuffer.shift())
        }
        // then send the new audio
        connection.send(pcm.buffer)
      } else {
        // not connected yet, save it for later
        audioBuffer.push(pcm.buffer)
      }
    }
    
    // wire up the audio pipeline
    source.connect(processor)
    processor.connect(audioContext.destination)

    
    // DEEPGRAM EVENT HANDLERS
    
    
    // when deepgram is ready to receive audio
    connection.on(LiveTranscriptionEvents.Open, () => {
      console.log("Deepgram connected! Sending audio...")
      isConnected = true
    })

    // when we get transcript results back
    connection.on(LiveTranscriptionEvents.Transcript, (data) => {
      if (data.channel?.alternatives?.[0]) {
        const text = data.channel.alternatives[0].transcript
        if (text) {
          console.log('Transcript:', text, 'isFinal:', data.is_final)
          // only add final transcripts (not the in-progress ones)
          if (data.is_final) {
            setCurrentTranscript(prev => {
              const newText = prev + (prev ? ' ' : '') + text
              currentTranscriptRef.current = newText
              return newText
            })
          }
        }
      }
    })

    // if something goes wrong
    connection.on(LiveTranscriptionEvents.Error, (err) => {
      console.error("Deepgram error:", err)
      if (finalTranscriptResolverRef.current) {
        finalTranscriptResolverRef.current(currentTranscriptRef.current)
        finalTranscriptResolverRef.current = null
      }
    })

    // when connection closes - this is when we know we have the FINAL transcript
    connection.on(LiveTranscriptionEvents.Close, () => {
      console.log("Deepgram connection closed, final transcript:", currentTranscriptRef.current)
      if (finalTranscriptResolverRef.current) {
        finalTranscriptResolverRef.current(currentTranscriptRef.current)
        finalTranscriptResolverRef.current = null
      }
    })

    console.log('Recording started, buffering audio while connecting...')
  }

  
  // STOP RECORDING
  // returns a promise that resolves with the final transcript
  // we have to wait for deepgram to finish processing
  
  const stopRecording = () => {
    return new Promise((resolve) => {
      console.log('Stopping recording, waiting for all transcripts...')
      
      // play the end sound
      playSound(endSound)
      
      // stop the audio pipeline
      if (audioContextRef.current) {
        audioContextRef.current.close()
        audioContextRef.current = null
      }

      // save the resolve function so the Close event can call it
      finalTranscriptResolverRef.current = resolve

      // tell deepgram we're done - this makes it send any remaining transcripts
      if (deepgramConnectionRef.current) {
        console.log('Finishing Deepgram connection...')
        deepgramConnectionRef.current.finish()
      }

      // timeout after 3 seconds just in case something goes wrong
      setTimeout(() => {
        if (finalTranscriptResolverRef.current) {
          console.log('Timeout waiting for connection close')
          finalTranscriptResolverRef.current(currentTranscriptRef.current)
          finalTranscriptResolverRef.current = null
        }
        deepgramConnectionRef.current = null
      }, 3000)
    })
  }

  
  // HOTKEY HANDLERS
  // these get called when you press/release Ctrl+Space
  // the hotkey itself is set up in Rust (see hotkey.rs)
  
  
  const handleHotkeyPressed = async () => {
    console.log('handleHotkeyPressed called')
    
    if (!apiKeyRef.current) {
      alert('Please set your Deepgram API key first')
      return
    }

    // show the recording overlay and lock scrolling
    document.body.style.overflow = 'hidden'
    setShowOverlay(true)
    setRecording(true)
    setCurrentTranscript('')
    currentTranscriptRef.current = ''
    
    // start the recording!
    startRecording()
  }

  const handleHotkeyReleased = async () => {
    console.log('handleHotkeyReleased called')
    
    // save scroll position so we can restore it after state updates
    const scrollPos = window.scrollY
    
    // hide overlay and unlock scroll
    setShowOverlay(false)
    setRecording(false)
    document.body.style.overflow = ''

    // stop recording and wait for the final transcript
    const finalTranscript = await stopRecording()
    console.log('Final transcript:', finalTranscript)
    
    if (finalTranscript?.trim()) {
      // we got some text! save it and show it
      console.log('Saving transcript:', finalTranscript)
      try {
        // save to file via rust backend
        const segment = await invoke('save_segment', { text: finalTranscript })
        // add to history (keep only top 10)
        setSegments(prev => [segment, ...prev].slice(0, 10))
        // put it in the editable text box
        setLastTranscript(finalTranscript)
        // also paste it at cursor position in other apps
        await invoke('insert_text_at_cursor', { text: finalTranscript })
        console.log('Text inserted at cursor')
      } catch (error) {
        console.error('Failed to save/insert transcript:', error)
      }
    } else {
      // no speech detected, play sorry sound
      playSound(sorrySound)
    }

    setCurrentTranscript('')
    currentTranscriptRef.current = ''
    
    // restore scroll position (react updates can mess with it)
    setTimeout(() => window.scrollTo(0, scrollPos), 0)
    requestAnimationFrame(() => window.scrollTo(0, scrollPos))
    
    console.log('handleHotkeyReleased completed')
  }

  
  // SETUP ON APP START
  
  useEffect(() => {
    console.log('App mounted - setting up hotkey listeners')
    
    // load saved api key and transcript history
    loadInitialData()

    // listen for hotkey events from rust backend
    const setupListeners = async () => {
      const hotkeyPressedUnlisten = await listen('hotkey-pressed', () => {
        console.log('Hotkey PRESSED event received')
        handleHotkeyPressed()
      })
      
      const hotkeyReleasedUnlisten = await listen('hotkey-released', () => {
        console.log('Hotkey RELEASED event received')
        handleHotkeyReleased()
      })

      console.log('Hotkey listeners registered')
      
      // cleanup when component unmounts
      return () => {
        hotkeyPressedUnlisten()
        hotkeyReleasedUnlisten()
      }
    }

    const cleanupPromise = setupListeners()
    
    return () => {
      cleanupPromise.then(cleanup => cleanup && cleanup())
    }
  }, [])

  // load saved data when app starts
  const loadInitialData = async () => {
    try {
      const savedKey = await invoke('load_api_key')
      if (savedKey) {
        setApiKey(savedKey)
        apiKeyRef.current = savedKey
        console.log('API key loaded')
        // get mic ready early
        initializeMicrophone()
      } else {
        setShowApiKeyModal(true)
      }

      const loadedSegments = await invoke('load_segments')
      setSegments(loadedSegments)
      console.log('Segments loaded:', loadedSegments.length)
    } catch (error) {
      console.error('Failed to load initial data:', error)
      setShowApiKeyModal(true)
    }
  }

  // save api key when user enters it
  const handleSaveApiKey = async (key) => {
    console.log('Saving API key...')
    try {
      await invoke('save_api_key', { key })
      setApiKey(key)
      apiKeyRef.current = key
      setShowApiKeyModal(false)
      console.log('API key saved!')
      initializeMicrophone()
    } catch (error) {
      console.error('Failed to save API key:', error)
      alert('Failed to save API key')
    }
  }

  
  // THE UI
  
  return (
    <div className="app">
      {/* Big dark overlay when recording - shows pulsing circle */}
      {showOverlay && (
        <div className="recording-overlay">
          <div className="overlay-content">
            <div className="recording-pulse"></div>
            <p>Listening...</p>
            <p className="transcript-preview">{currentTranscript || '...'}</p>
          </div>
        </div>
      )}

      {/* Modal for entering API key */}
      {showApiKeyModal && (
        <ApiKeyModal onSave={handleSaveApiKey} />
      )}

      {/* Header with title and status */}
      <header>
        <h1>Wispr Flow Clone</h1>
        <div className="header-status">
          <div className="hotkey-indicator">
            <kbd>Ctrl</kbd>+<kbd>Space</kbd>
          </div>
          <div className={`connection-status ${micReady ? 'connected' : 'disconnected'}`}>
            {micReady ? '🎤 Ready' : '⚪ Not ready'}
          </div>
        </div>
      </header>

      <main>
        {/* Live transcription display */}
        <section className="live-panel">
          <h2>Live Transcription</h2>
          <div className={`transcript-box ${recording ? 'recording' : ''}`}>
            {recording && (
              <div className="recording-indicator">
                <span className="pulse-dot"></span>
                Recording...
              </div>
            )}
            <p>{currentTranscript || 'Press Ctrl+Space to start recording'}</p>
          </div>
        </section>

        {/* Editable box for the last transcript */}
        <section className="edit-panel">
          <h2>Latest Transcript</h2>
          <textarea
            className="edit-transcript-box"
            value={lastTranscript}
            onChange={(e) => setLastTranscript(e.target.value)}
            placeholder="Your last transcription will appear here..."
          />
          <div className="edit-actions">
            <button 
              className="copy-btn"
              onClick={() => navigator.clipboard.writeText(lastTranscript)}
              disabled={!lastTranscript}
            >
              📋 Copy
            </button>
            <button 
              className="clear-btn"
              onClick={() => setLastTranscript('')}
              disabled={!lastTranscript}
            >
              ✕ Clear
            </button>
          </div>
        </section>

        {/* History of past transcripts */}
        <section className="history-panel">
          <SegmentHistory segments={segments} onCopy={() => {}} />
        </section>
      </main>

      {/* Settings button */}
      <footer>
        <button onClick={() => setShowApiKeyModal(true)} className="settings-btn">
          ⚙️ Settings
        </button>
      </footer>
    </div>
  )
}
