import type { FeatureModule } from './types'

// Observability
import { errorTrackingFeature } from './observability/error-tracking'

// Security
import { rateLimitingFeature } from './security/rate-limiting'
import { secureHeadersFeature } from './security/secure-headers'

// DevOps
import { envValidationFeature } from './devops/env-validation'

// Legal
import { privacyPolicyFeature } from './legal/privacy-policy'
import { termsOfServiceFeature } from './legal/terms-of-service'

// Testing
import { unitTestsFeature } from './testing/unit-tests'
import { ciPipelineFeature } from './testing/ci-pipeline'

// Billing
import { stripeSubscriptionFeature } from './billing/stripe-subscription'

// Auth
import { socialAuthFeature } from './auth/social-auth'

const FEATURE_REGISTRY: FeatureModule[] = [
  // Tier 1 — Highest investor impact
  errorTrackingFeature,
  rateLimitingFeature,
  secureHeadersFeature,
  envValidationFeature,
  privacyPolicyFeature,
  termsOfServiceFeature,
  unitTestsFeature,
  ciPipelineFeature,
  stripeSubscriptionFeature,
  socialAuthFeature,
]

let registryCache: FeatureModule[] | null = null

export function getFeatureRegistry(): FeatureModule[] {
  if (!registryCache) {
    registryCache = FEATURE_REGISTRY
  }
  return registryCache
}

export function getFeatureById(id: string): FeatureModule | undefined {
  return getFeatureRegistry().find((f) => f.id === id)
}

export function getFeaturesByCategory(category: string): FeatureModule[] {
  return getFeatureRegistry().filter((f) => f.category === category)
}
