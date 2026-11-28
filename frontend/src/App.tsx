import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Contained, Layout } from './components/Layout'
import { Demo } from './pages/Demo'
import { History } from './pages/History'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { NewRun } from './pages/NewRun'
import { NotFound } from './pages/NotFound'
import { RunPage } from './pages/RunPage'
import { SharedRun } from './pages/SharedRun'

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
            <Route path="history" element={<History />} />
            <Route path="login" element={<Login />} />
            <Route path="share/:token" element={<SharedRun />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
