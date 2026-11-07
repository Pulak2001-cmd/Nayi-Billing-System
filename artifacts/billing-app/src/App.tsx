import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Layout } from '@/components/layout';
import NotFound from '@/pages/not-found';
import InvoicesList from '@/pages/invoices-list';
import InvoiceForm from '@/pages/invoice-form';
import InvoiceDetail from '@/pages/invoice-detail';
import InvoiceEdit from '@/pages/invoice-edit';
import { Route, Switch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

// Keep dashboard-only dependencies (including charts) off other routes.
const Dashboard = lazy(() => import('@/pages/dashboard'));

function DashboardRoute() {
  return (
    <Suspense
      fallback={
        <Layout>
          <div className="p-4 md:p-8" role="status" aria-live="polite">
            <p className="text-sm text-muted-foreground">Loading dashboard…</p>
          </div>
        </Layout>
      }
    >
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
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
