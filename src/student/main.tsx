import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './student.css'
import './day.css'
import StudentApp from './StudentApp'

createRoot(document.getElementById('root')!).render(<StrictMode><StudentApp /></StrictMode>)
