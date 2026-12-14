import { describe, expect, it } from 'vitest';
import { ApiError, jsonBody } from './api';

describe('API client utilities', () => {
  it('preserves status and backend message for failed requests', () => {
    const error = new ApiError('Order is already delivered', 409, { detail: 'Order is already delivered' });
    expect(error.name).toBe('ApiError');
    expect(error.status).toBe(409);
    expect(error.message).toBe('Order is already delivered');
  });

  it('serializes request payloads without changing their fields', () => {
    const payload = { order_id: 'ord-1', location_consent: true };
    expect(JSON.parse(jsonBody(payload))).toEqual(payload);
  });
});
