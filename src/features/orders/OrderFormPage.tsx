import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ButtonLink } from '@/src/components/ui/Button';
import { OrderForm } from '@/src/features/orders/components/OrderForm';
import { clientService, orderService } from '@/src/services';

/** Loads what the form needs. The form itself starts once every value is known. */
export default function OrderFormPage() {
  const { orderId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { activeUser, hasPermission } = useSession();
  const onBehalf = !hasPermission('order:create');

  const clients = useQuery({ queryKey: ['clients', activeUser.id], queryFn: () => clientService.getClients(activeUser.id) });
  const products = useQuery({ queryKey: ['products', 'active'], queryFn: () => clientService.getProducts({ activeOnly: true }) });
  const order = useQuery({
    queryKey: ['order', activeUser.id, orderId ?? 'new'],
    queryFn: () => (orderId ? orderService.getOrderById(activeUser.id, orderId) : null),
  });

  const title = orderId ? 'Edit draft' : onBehalf ? 'Enter a paper order' : 'New order';
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Orders', to: '/orders' }, { label: title }]}
        title={title}
        description={onBehalf ? 'For an order that a salesman could only take on paper. It is recorded in their name.' : undefined}
      />
      <QueryView query={clients} skeletonClassName="h-96">
        {(clientList) => (
          <QueryView query={products} skeletonClassName="h-96">
            {(productList) => (
              <QueryView query={order} skeletonClassName="h-96">
                {(bundle) =>
                  orderId && !bundle?.order.allowedActions.includes('edit') ? (
                    <EmptyState
                      title="This order cannot be edited"
                      description="Only your own drafts can be edited. Changing a submitted order is undecided (OD-17)."
                      action={<ButtonLink to={bundle ? `/orders/${orderId}` : '/orders'}>{bundle ? 'View the order' : 'All orders'}</ButtonLink>}
                    />
                  ) : (
                    <OrderForm
                      key={orderId ?? 'new'}
                      order={bundle?.order}
                      clients={clientList}
                      products={productList}
                      initialClientId={params.get('clientId')}
                      onBehalf={onBehalf}
                      onDone={(id) => navigate(`/orders/${id}`)}
                      onDraftKept={(id) => navigate(`/orders/${id}/edit`, { replace: true })}
                    />
                  )
                }
              </QueryView>
            )}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}
