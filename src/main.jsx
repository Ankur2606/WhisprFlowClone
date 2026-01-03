// main.jsx - this is where our app starts, like the main() function
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// just render our main App component, nothing fancy
createRoot(document.getElementById('root')).render(<App />)
