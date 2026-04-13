import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { packageSignal, fileSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const stripeSubscriptionFeature: FeatureModule = {
  id: 'stripe-subscription',
  name: 'Stripe Subscription Billing',
  category: 'billing',
  tier: 2,
  investorQuestion: '"How do you monetize? Can you show MRR growth?"',
  whyItMatters:
    'Revenue is the single most important metric for investors. Without Stripe integrated, you have no verifiable revenue. Subscription billing with proper webhook handling enables MRR tracking and churn visibility.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['stripe'])
    const file = fileSignal(
      ctx,
      [/stripe\.(ts|js)$/, /billing\.(ts|js)$/, /api\/webhooks\/stripe/, /api\/billing\//],
      'Stripe integration file'
    )
    const webhookRoute = fileSignal(
      ctx,
      [/webhooks\/stripe/, /stripe\/webhook/],
      'Stripe webhook route'
    )
    const checkoutSession = fileSignal(
      ctx,
      [/checkout|create-checkout|billing-portal/],
      'Stripe checkout session route'
    )

    const combined = combineSignals([pkg, file, webhookRoute, checkoutSession], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !pkg.found ? 'stripe npm package not found' : '',
              !webhookRoute.found
                ? 'No Stripe webhook handler found — required to handle subscription events'
                : '',
              !checkoutSession.found
                ? 'No checkout session endpoint found — needed to start subscriptions'
                : '',
            ].filter(Boolean)
          : combined.status === 'missing'
          ? ['No Stripe integration found']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'
    const appDir = ctx.fileTree.some((f) => f.path.startsWith('src/app/')) ? 'src/app' : 'app'

    const stripeLib = `import Stripe from 'stripe'

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-04-10',
  typescript: true,
})

export const PLANS = {
  FREE: {
    name: 'Free',
    priceId: null,
    features: ['Up to 3 projects', 'Basic features'],
  },
  PRO: {
    name: 'Pro',
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    features: ['Unlimited projects', 'All features', 'Priority support'],
  },
} as const
`

    const checkoutRoute = `import { stripe } from '@/lib/stripe'
import { getServerSession } from 'next-auth'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const session = await getServerSession()
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { priceId, successUrl, cancelUrl } = await request.json()

  const checkoutSession = await stripe.checkout.sessions.create({
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl ?? \`\${process.env.NEXTAUTH_URL}/dashboard?success=1\`,
    cancel_url: cancelUrl ?? \`\${process.env.NEXTAUTH_URL}/pricing\`,
    customer_email: session.user.email,
    metadata: { userId: session.user.email },
  })

  return NextResponse.json({ url: checkoutSession.url })
}
`

    const webhookRoute = `import { stripe } from '@/lib/stripe'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import type Stripe from 'stripe'

export async function POST(request: Request) {
  const body = await request.text()
  const signature = headers().get('stripe-signature')!

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err) {
    return NextResponse.json(
      { error: 'Invalid webhook signature' },
      { status: 400 }
    )
  }

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription
      // TODO: Update user subscription status in your database
      console.log('Subscription updated:', subscription.id, subscription.status)
      break
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      // TODO: Downgrade user to free plan
      console.log('Subscription cancelled:', subscription.id)
      break
    }

    case 'invoice.payment_failed': {
      // TODO: Send dunning email, notify user
      console.log('Payment failed:', event.data.object)
      break
    }
  }

  return NextResponse.json({ received: true })
}
`

    return [
      {
        path: `src/lib/stripe.${ext}`,
        operation: 'create',
        description: 'Stripe client singleton with subscription plan definitions',
        content: stripeLib,
        envVars: [
          { key: 'STRIPE_SECRET_KEY', description: 'Stripe secret API key', example: 'sk_live_...', required: true },
          { key: 'STRIPE_PRO_PRICE_ID', description: 'Stripe Price ID for the Pro plan', example: 'price_1...', required: true },
        ],
      },
      {
        path: `${appDir}/api/billing/checkout/route.${ext}`,
        operation: 'create',
        description: 'POST /api/billing/checkout — creates a Stripe Checkout Session',
        content: checkoutRoute,
        envVars: [],
      },
      {
        path: `${appDir}/api/webhooks/stripe/route.${ext}`,
        operation: 'create',
        description: 'POST /api/webhooks/stripe — handles subscription lifecycle events',
        content: webhookRoute,
        envVars: [
          { key: 'STRIPE_WEBHOOK_SECRET', description: 'Stripe webhook signing secret (from dashboard or CLI)', example: 'whsec_...', required: true },
        ],
      },
    ]
  },

  async generateTests(_ctx: RepoContext): Promise<TestFile[]> {
    return []
  },
}
