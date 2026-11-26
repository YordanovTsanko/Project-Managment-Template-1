import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/services/queryClient';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { BackendGate } from '@/components/BackendGate';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { WorkspaceProvider } from '@/context/WorkspaceContext';
import { router } from '@/routes/router';

const queryClient = createQueryClient();

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" closeButton richColors={false} toastOptions={{ duration: 4500 }} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BackendGate>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <WorkspaceProvider>
              <RouterProvider router={router} />
            </WorkspaceProvider>
          </AuthProvider>
        </QueryClientProvider>
      </BackendGate>
      <ThemedToaster />
    </ThemeProvider>
  );
}
