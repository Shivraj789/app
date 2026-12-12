import type { Order } from '../types.ts';

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(url, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error((data as { error?: string; message?: string }).error || (data as { message?: string }).message || 'Request failed');
  }
  return data as T;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateGstInvoiceHtml(order: Order, businessName: string, gstin: string, warehouseAddress: string): string {
  const rows = order.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e5e5e5;">${idx + 1}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e5e5;">
          <strong>${escapeHtml(item.name)}</strong><br/>
          <span style="color:#666;font-size:12px;">SKU: ${escapeHtml(item.sku)} · HSN: ${escapeHtml(item.hsnCode)}</span>
        </td>
        <td style="padding:10px;border-bottom:1px solid #e5e5e5;text-align:right;">${item.quantity}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e5e5;text-align:right;">${item.gstRate}%</td>
        <td style="padding:10px;border-bottom:1px solid #e5e5e5;text-align:right;">₹${(item.unitPrice * item.quantity).toLocaleString('en-IN')}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Tax Invoice ${escapeHtml(order.orderNumber)}</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:820px;margin:40px auto;padding:24px;color:#0a0a0a;border:1px solid #d4d4d4;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0a0a0a;padding-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">${escapeHtml(businessName)}</h1>
      <p style="margin:4px 0;font-size:12px;color:#525252;">GSTIN: ${escapeHtml(gstin)} · sinchi.shop</p>
      <p style="margin:2px 0;font-size:12px;color:#525252;">${escapeHtml(warehouseAddress)}</p>
    </div>
    <div style="text-align:right;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#525252;">Tax Invoice</div>
      <div style="font-size:18px;font-weight:700;">${escapeHtml(order.orderNumber)}</div>
      <div style="font-size:12px;color:#525252;">Date: ${escapeHtml(formatDate(order.createdAt))}</div>
    </div>
  </div>
  <div style="display:flex;justify-content:space-between;margin:24px 0;font-size:13px;">
    <div>
      <div style="font-weight:600;margin-bottom:4px;">Billed & Shipped To</div>
      <div>${escapeHtml(order.customerName)}</div>
      <div>${escapeHtml(order.deliveryAddress.line1)}</div>
      <div>${escapeHtml(order.deliveryAddress.city)}, ${escapeHtml(order.deliveryAddress.state)} - ${escapeHtml(order.deliveryAddress.pincode)}</div>
      <div>Phone: ${escapeHtml(order.customerPhone)}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:600;margin-bottom:4px;">Fulfillment Details</div>
      <div>Payment: ${escapeHtml(order.paymentMethod)} (${escapeHtml(order.paymentStatus)})</div>
      <div>Txn ID: ${escapeHtml(order.transactionId)}</div>
      <div>Courier: ${escapeHtml(order.shippingPartner)}</div>
      <div>AWB: ${escapeHtml(order.awbNumber)}</div>
    </div>
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead>
      <tr style="background:#f5f5f5;text-align:left;">
        <th style="padding:10px;border-bottom:1px solid #0a0a0a;">#</th>
        <th style="padding:10px;border-bottom:1px solid #0a0a0a;">Item & HSN</th>
        <th style="padding:10px;border-bottom:1px solid #0a0a0a;text-align:right;">Qty</th>
        <th style="padding:10px;border-bottom:1px solid #0a0a0a;text-align:right;">GST</th>
        <th style="padding:10px;border-bottom:1px solid #0a0a0a;text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div style="margin-top:20px;display:flex;justify-content:flex-end;">
    <table style="width:280px;font-size:13px;">
      <tr><td style="padding:4px 0;color:#525252;">Subtotal (Incl. GST)</td><td style="text-align:right;">₹${order.subtotal.toLocaleString('en-IN')}</td></tr>
      <tr><td style="padding:4px 0;color:#525252;">Includes GST Component</td><td style="text-align:right;">₹${order.gstAmount.toLocaleString('en-IN')}</td></tr>
      <tr><td style="padding:4px 0;color:#525252;">Discount</td><td style="text-align:right;">-₹${order.discountAmount.toLocaleString('en-IN')}</td></tr>
      <tr><td style="padding:4px 0;color:#525252;">Shipping</td><td style="text-align:right;">₹${order.shippingCharge.toLocaleString('en-IN')}</td></tr>
      <tr style="font-weight:700;font-size:15px;border-top:2px solid #0a0a0a;"><td style="padding-top:8px;">Grand Total</td><td style="padding-top:8px;text-align:right;">₹${order.totalAmount.toLocaleString('en-IN')}</td></tr>
    </table>
  </div>
  <p style="margin-top:32px;font-size:11px;color:#737373;border-top:1px solid #e5e5e5;padding-top:12px;">
    Computer-generated GST Tax Invoice by Sinchi Global Enterprises (sinchi.shop). Support: +91 8178113522
  </p>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
