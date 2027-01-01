const developmentRef = 'zjbhaeogmbopjpupdyfy'

// Pure validation so tests never load credentials or create clients.
export function approvedEndpoint(env: NodeJS.ProcessEnv): string | null {
  const target = env.EVENTSPHERE_ENVIRONMENT
  const ref = env.EVENTSPHERE_EXPECTED_PROJECT_REF
  const url = env.NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL?.trim().replace(/\/$/, '')
  if (!ref || !/^[a-z]{20}$/.test(ref) || url !== `https://${ref}.supabase.co`) return null

  const deployment = env.VERCEL_ENV
  const branch = env.VERCEL_GIT_COMMIT_REF
  if (target === 'production') {
    if (ref === developmentRef || deployment !== 'production' || branch !== 'main') return null
  } else if (target === 'development') {
    if (ref !== developmentRef) return null
    if (deployment === 'production' && branch !== 'develop') return null
    if (env.VERCEL && !deployment) return null
  } else {
    return null
  }
  return url
}
