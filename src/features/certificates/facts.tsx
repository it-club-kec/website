export function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(5rem,auto)_minmax(0,1fr)] gap-x-6 gap-y-3 tablet:gap-x-10">
      {facts.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="type-body-sm text-muted">{name}</dt>
          <dd className="type-body-md-strong wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
