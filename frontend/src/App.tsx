import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Contained, Layout } from './components/Layout'
import { Demo } from './pages/Demo'
import { Landing } from './pages/Landing'
import { NotFound } from './pages/NotFound'
import { Placeholder } from './pages/Placeholder'
import { NewRun } from './pages/NewRun'
import { RunPage } from './pages/RunPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route element={<Contained />}>
            <Route path="demo" element={<Demo />} />
            <Route path="new" element={<NewRun />} />
            <Route path="runs/:id" element={<RunPage />} />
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
