import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Contained, Layout } from './components/Layout'
import { Demo } from './pages/Demo'
import { Landing } from './pages/Landing'
import { NotFound } from './pages/NotFound'
import { Placeholder } from './pages/Placeholder'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route element={<Contained />}>
            <Route path="demo" element={<Demo />} />
            <Route path="new" element={<Placeholder title="New run" />} />
            <Route path="runs/:id" element={<Placeholder title="Run results" />} />
            <Route path="history" element={<Placeholder title="History" />} />
            <Route path="login" element={<Placeholder title="Sign in" />} />
            <Route path="share/:token" element={<Placeholder title="Shared run" />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
