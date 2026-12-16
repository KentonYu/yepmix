import { cents, type Plan } from './offers'

export const checkoutTest = import.meta.env.VITE_CHECKOUT === 'test'
const rates = cents[checkoutTest ? 'test' : 'prod']
export const price = (plan: Plan = 'single') => '$' + (rates[plan] / 100).toFixed(2)
