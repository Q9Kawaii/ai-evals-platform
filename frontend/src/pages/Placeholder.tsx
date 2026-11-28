export function Placeholder({ title }: { title: string }) {
  return (
    <section>
      <h1 className="text-3xl font-bold text-text-strong">{title}</h1>
      <p className="mt-3 text-muted">Coming soon.</p>
    </section>
  )
}
