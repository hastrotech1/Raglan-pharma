import { loadPage, PageLoadError } from '@/src/app/router/lazyPage';
import { orderService, sessionService } from '@/src/services';

const DATA_KEY = 'raglan-oms-demo-data-v2';
const SALES = 'u-sales-1';
const input = () => ({
  clientRequestId: `test-${Math.random()}`,
  clientId: 'c-101',
  delivery: { line1: '18 Demo Street', city: 'Exampleton', postcode: 'ZZ10 1AA', country: 'GB' },
  deliveryInstructions: '',
  notes: '',
  lines: [{ productId: 'p-1', quantity: 4 }],
});

afterEach(() => jest.restoreAllMocks());

describe('a page that does not download', () => {
  const fail = () => Promise.reject(new Error('Failed to fetch'));
  beforeEach(() => sessionStorage.clear());

  it('reloads once, then reports the failure', async () => {
    const reload = jest.fn();
    void loadPage(fail, reload);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reload).toHaveBeenCalledTimes(1);
    await expect(loadPage(fail, reload)).rejects.toBeInstanceOf(PageLoadError);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload while offline', async () => {
    jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const reload = jest.fn();
    await expect(loadPage(fail, reload)).rejects.toBeInstanceOf(PageLoadError);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when storage is blocked, because it could not notice a loop', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const reload = jest.fn();
    await expect(loadPage(fail, reload)).rejects.toBeInstanceOf(PageLoadError);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('two tabs', () => {
  it("builds on the other tab's work and never reuses its ids", async () => {
    const before = localStorage.getItem(DATA_KEY) ?? '';
    const theirs = await orderService.createOrder(SALES, input());
    const afterTheirs = localStorage.getItem(DATA_KEY) ?? '';

    // Put this tab back to before the save, then let the other tab's save arrive in storage.
    localStorage.setItem(DATA_KEY, before);
    expect(await orderService.getOrderById(SALES, theirs.id)).toBeNull();
    localStorage.setItem(DATA_KEY, afterTheirs);

    const mine = await orderService.createOrder(SALES, input());
    expect(mine.id).not.toBe(theirs.id);
    expect(await orderService.getOrderById(SALES, theirs.id)).not.toBeNull();
  });

  it('keeps working from memory when storage is full or blocked', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    const first = await orderService.createOrder(SALES, input());
    expect(await orderService.getOrderById(SALES, first.id)).not.toBeNull();
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const second = await orderService.createOrder(SALES, input());
    expect(await orderService.getOrderById(SALES, first.id)).not.toBeNull();
    expect(second.id).not.toBe(first.id);
  });

  it('tells this tab about changes to the demo data only, until it stops listening', () => {
    const listener = jest.fn();
    const stop = sessionService.onChangedElsewhere(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    expect(listener).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: DATA_KEY }));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    window.dispatchEvent(new StorageEvent('storage', { key: DATA_KEY }));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
