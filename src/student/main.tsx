import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './student.css'
import './day.css'
import StudentApp from './StudentApp'
import '../features/paths/lux.css'
import { lux } from './core'

lux()
createRoot(document.getElementById('root')!).render(<StrictMode><StudentApp /></StrictMode>)
