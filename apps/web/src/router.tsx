import { createBrowserRouter } from 'react-router'
import { AppLayout, AuthLayout, NotFound } from './layout'

/** Each page is its own chunk, loaded on first visit. */
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
})

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', ...page(() => import('./pages/Auth'), 'Login') },
      { path: '/register', ...page(() => import('./pages/Auth'), 'Register') },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/', ...page(() => import('./pages/Home'), 'Home') },
      { path: '/new', ...page(() => import('./pages/NewRequest'), 'NewRequest') },
      { path: '/requests', ...page(() => import('./pages/Requests'), 'Requests') },
      { path: '/requests/:id', ...page(() => import('./pages/RequestDetail'), 'RequestDetail') },
      { path: '/wallet', ...page(() => import('./pages/Wallet'), 'Wallet') },
      { path: '/wallet/top-up', ...page(() => import('./pages/TopUp'), 'TopUp') },
      { path: '/account', ...page(() => import('./pages/Account'), 'Account') },
      { path: '*', element: <NotFound /> },
    ],
  },
])
