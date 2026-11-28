import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { NotFound } from './pages/NotFound'
import { Placeholder } from './pages/Placeholder'
import { Demo } from './pages/Demo'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Placeholder title="EvalLens" />} />
          <Route path="demo" element={<Demo />} />
          <Route path="new" element={<Placeholder title="New run" />} />
          <Route path="runs/:id" element={<Placeholder title="Run results" />} />
          <Route path="history" element={<Placeholder title="History" />} />
          <Route path="login" element={<Placeholder title="Sign in" />} />
          <Route path="share/:token" element={<Placeholder title="Shared run" />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
