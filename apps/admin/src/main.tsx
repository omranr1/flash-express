import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ToastProvider } from '@flash/ui'
import { queryClient } from './api'
import { AdminLayout, LoginPage, NotFound } from './layout'
import './index.css'

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
})

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <AdminLayout />,
    children: [
      { path: '/', ...page(() => import('./pages/Dashboard'), 'Dashboard') },
      { path: '/requests', ...page(() => import('./pages/Requests'), 'Requests') },
      { path: '/requests/:id', ...page(() => import('./pages/RequestDetail'), 'RequestDetail') },
      { path: '/top-ups', ...page(() => import('./pages/TopUps'), 'TopUps') },
      { path: '/customers', ...page(() => import('./pages/Customers'), 'Customers') },
      { path: '/customers/:id', ...page(() => import('./pages/Customers'), 'CustomerDetail') },
      { path: '/shipping', ...page(() => import('./pages/Shipping'), 'Shipping') },
      { path: '/payment-methods', ...page(() => import('./pages/PaymentMethods'), 'PaymentMethods') },
      { path: '/settings', ...page(() => import('./pages/Settings'), 'Settings') },
      { path: '*', element: <NotFound /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
