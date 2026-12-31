/**
 * Server-owned billing catalog. Never accept a client-provided price.
 * Prices are IDR and intentionally centralized for review before launch.
 */
export const BILLING_CATALOG = Object.freeze({
  credits_100: Object.freeze({ code: 'credits_100', kind: 'credits', title: '100 AI Credits', amount: 25000, credits: 100, currency: 'IDR' }),
  credits_500: Object.freeze({ code: 'credits_500', kind: 'credits', title: '500 AI Credits', amount: 99000, credits: 500, currency: 'IDR' }),
  credits_1500: Object.freeze({ code: 'credits_1500', kind: 'credits', title: '1,500 AI Credits', amount: 249000, credits: 1500, currency: 'IDR' }),
  studio_monthly: Object.freeze({ code: 'studio_monthly', kind: 'subscription', title: 'Studio Monthly', amount: 149000, durationDays: 30, formats: ['dxf', 'pdf', 'svg'], currency: 'IDR' }),
  studio_annual: Object.freeze({ code: 'studio_annual', kind: 'subscription', title: 'Studio Annual', amount: 1490000, durationDays: 365, formats: ['dxf', 'pdf', 'svg', 'glb'], currency: 'IDR' }),
  export_dxf: Object.freeze({ code: 'export_dxf', kind: 'export', title: 'DXF Export', amount: 15000, format: 'dxf', currency: 'IDR' }),
  export_pdf: Object.freeze({ code: 'export_pdf', kind: 'export', title: 'PDF Export', amount: 10000, format: 'pdf', currency: 'IDR' }),
  export_svg: Object.freeze({ code: 'export_svg', kind: 'export', title: 'SVG Export', amount: 10000, format: 'svg', currency: 'IDR' }),
  export_glb: Object.freeze({ code: 'export_glb', kind: 'export', title: 'GLB Export', amount: 25000, format: 'glb', currency: 'IDR' })
});

export function getBillingProduct(code) {
  if (typeof code !== 'string') return null;
  return BILLING_CATALOG[code] || null;
}
