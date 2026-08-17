import { BrowserRouter, Routes, Route } from 'react-router-dom'
import InscriptionForm from './components/InscriptionForm'
import Dashboard from './components/Dashboard'
import Login from './components/Login'
import StudentDetails from './components/StudentDetails'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<InscriptionForm />} />
        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<Dashboard />} />
        {/* Nouvelle route pour la fiche détails avec l'ID de l'élève */}
        <Route path="/admin/student/:id" element={<StudentDetails />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App