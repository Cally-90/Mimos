import { Skeleton } from '@/components/ui/card';

export default function DashboardLoading() {
  return <div className="space-y-6" aria-label="A carregar dashboard"><Skeleton className="h-9 w-64" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-32" />)}</div>
    <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-96" /><Skeleton className="h-96" /></div><Skeleton className="h-72" /></div>;
}
