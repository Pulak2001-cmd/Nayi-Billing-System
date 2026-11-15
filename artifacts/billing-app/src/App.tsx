import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Layout } from '@/components/layout';
import InvoicesList from '@/pages/invoices-list';
import InvoiceForm from '@/pages/invoice-form';
import InvoiceDetail from '@/pages/invoice-detail';
import InvoiceEdit from '@/pages/invoice-edit';
import CompaniesPage from '@/pages/companies';
import AdminUsersPage from '@/pages/admin-users';
import DirectoryPage from '@/pages/directory';
import LoginPage from '@/pages/login';
import { AuthProvider, useAuth } from '@/lib/auth';
import { Route, Switch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

const Dashboard = lazy(() => import('@/pages/dashboard'));

function DashboardRoute() {
  return (
    <Suspense fallback={
      <Layout>
        <div className="p-4 md:p-8" role="status" aria-live="polite">
          <p className="text-sm text-muted-foreground">Loading dashboard…</p>
        </div>
      </Layout>
    }>
      <Dashboard />
    </Suspense>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={DashboardRoute} />
      <Route path="/invoices" component={InvoicesList} />
      <Route path="/invoices/new" component={InvoiceForm} />
      <Route path="/invoices/:id/edit" component={InvoiceEdit} />
      <Route path="/invoices/:id" component={InvoiceDetail} />
      <Route path="/companies" component={CompaniesPage} />
      <Route path="/directory" component={DirectoryPage} />
      <Route path="/admin/users" component={AdminUsersPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <AuthenticatedApp />
          </WouterRouter>
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function AuthenticatedApp() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading secure workspace…</p>
      </main>
    );
  }
  return user ? <Router /> : <LoginPage />;
}

export default App;
