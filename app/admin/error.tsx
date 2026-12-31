'use client'
export default function AdminError({reset}:{reset:()=>void}) {
  return <section className="panel" role="alert">Unable to load admin data. Check your connection and try again.
    <button className="pill ml-3" onClick={reset}>Retry</button></section>
}
