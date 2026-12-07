import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './student.css'
import StudentApp from './StudentApp'

createRoot(document.getElementById('root')!).render(<StrictMode><StudentApp /></StrictMode>)
