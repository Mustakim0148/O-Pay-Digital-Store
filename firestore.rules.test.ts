// Dirty Dozen security rule verification specification for O-Pay Digital Store.
// Run against Firebase Rules Emulator if @firebase/rules-unit-testing is configured.

export const DIRTY_DOZEN_CASES = [
  { name: 'Shadow field injection on category', path: '/categories/101', expectDenied: true },
  { name: 'Unauthenticated product create', path: '/products/201', expectDenied: true },
  { name: 'Oversized document ID poisoning', path: `/products/${'a'.repeat(300)}`, expectDenied: true },
  { name: 'Customer self-assigning admin role', path: '/users/user1', expectDenied: true },
  { name: 'Customer tampering with is_active', path: '/users/user1', expectDenied: true },
  { name: 'Non-owner reading another user PII', path: '/users/user2', expectDenied: true },
  { name: 'Customer changing order total_amount', path: '/orders/301', expectDenied: true },
  { name: 'Customer shortcutting order to Completed', path: '/orders/301', expectDenied: true },
  { name: 'Customer mutating Completed order', path: '/orders/301', expectDenied: true },
  { name: 'Forged updatedAt timestamp', path: '/orders/301', expectDenied: true },
  { name: 'Unbounded packages array (>40)', path: '/products/202', expectDenied: true },
  { name: 'Unverified email spoofing admin', path: '/categories/102', expectDenied: true },
];
