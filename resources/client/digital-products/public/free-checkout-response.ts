type CompletedFreeCheckout = {
  order_id: string;
  status: 'paid' | 'fulfilled' | 'completed';
};

export function isSuccessfulFreeCheckoutResponse(
  paymentMode: 'chapa' | 'direct' | 'free' | 'unavailable' | undefined,
  payload: unknown,
): payload is CompletedFreeCheckout {
  if (paymentMode !== 'free' || typeof payload !== 'object' || payload === null) {
    return false;
  }

  return (
    'order_id' in payload &&
    typeof payload.order_id === 'string' &&
    payload.order_id.trim().length > 0 &&
    'status' in payload &&
    (payload.status === 'paid' ||
      payload.status === 'fulfilled' ||
      payload.status === 'completed')
  );
}
