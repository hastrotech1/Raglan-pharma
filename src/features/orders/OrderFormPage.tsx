import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
  const amending = useLocation().pathname.endsWith('/change');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { activeUser, activeRole, hasPermission } = useSession();
  const onBehalf = activeRole !== 'SALESMAN' && hasPermission('order:create:on-behalf');

  const clients = useQuery({ queryKey: ['clients', activeUser.id], queryFn: () => clientService.getClients(activeUser.id) });
  const products = useQuery({ queryKey: ['products', 'active'], queryFn: () => clientService.getProducts({ activeOnly: true }) });
  const order = useQuery({
    queryKey: ['order', activeUser.id, orderId ?? 'new'],
    queryFn: () => (orderId ? orderService.getOrderById(activeUser.id, orderId) : null),
  });

  const title = amending ? 'Change order' : orderId ? 'Edit draft' : onBehalf ? 'Enter a paper order' : 'New order';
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
                  orderId && !bundle?.order.allowedActions.includes(amending ? 'amend' : 'edit') ? (
                    <EmptyState
                      title={amending ? 'This order can no longer be changed' : 'This order cannot be edited'}
                      description={amending ? 'Picking has started, credit has been decided, or the order is closed (OD-17).' : 'Only your own drafts can be edited here.'}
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
                      amending={amending}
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
