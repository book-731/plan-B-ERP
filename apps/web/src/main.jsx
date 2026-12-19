import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App.jsx';
import './styles.css';

const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30000 } }
});

createRoot(document.getElementById('root')).render(
    <QueryClientProvider client={queryClient}><App /></QueryClientProvider>
);
